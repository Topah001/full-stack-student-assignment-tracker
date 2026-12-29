import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { sessions, users } from "@/db/schema";
import { audit } from "@/lib/admin";
import { fail, json, readBody } from "@/lib/api";
import { hashPassword } from "@/lib/auth";
import { mailSecret } from "@/lib/mailer";
import { checkResetToken, resetTokenUserId } from "@/lib/reset-token";
import { clearLoginFailures, clientIpFromHeaders } from "@/lib/security-events";
import { password, ValidationError } from "@/lib/validation";

const BAD_LINK = "This link has expired or was already used. Ask for a new one.";

/** Sets a new password from an emailed link and signs the account out everywhere. */
export async function POST(request: Request) {
  try {
    const body = await readBody(request);
    const next = password(body.password, { forSignup: true });
    const id = resetTokenUserId(body.token);
    if (!id) return fail(BAD_LINK);

    const [user] = await db.select().from(users).where(eq(users.id, id)).limit(1);
    if (!user || user.status !== "active" || !checkResetToken(String(body.token), user, mailSecret)) return fail(BAD_LINK);

    const changed = await db.transaction(async (tx) => {
      // Matching the old hash makes the link single-use even when it is submitted twice at once.
      const updated = await tx
        .update(users)
        .set({ passwordHash: hashPassword(next) })
        .where(and(eq(users.id, user.id), eq(users.passwordHash, user.passwordHash)))
        .returning({ id: users.id });
      if (!updated.length) return false;
      await tx.delete(sessions).where(eq(sessions.userId, user.id));
      return true;
    });
    if (!changed) return fail(BAD_LINK);

    clearLoginFailures(user.email);
    if (user.role === "admin") {
      await audit(user, clientIpFromHeaders(request.headers), "user.password_reset", { type: "user", id: user.id, label: user.email }).catch(
        (error) => console.error("[reset] audit failed", error),
      );
    }
    return json({ ok: true });
  } catch (error) {
    if (error instanceof ValidationError) return fail(error.message, error.status);
    console.error("[reset]", error);
    return fail("Something went wrong on our side. Please try again.", 500);
  }
}
