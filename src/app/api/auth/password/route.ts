import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { sessions, users } from "@/db/schema";
import { audit } from "@/lib/admin";
import { fail, json, readBody, withUser } from "@/lib/api";
import { createSession, hashPassword, verifyPassword } from "@/lib/auth";
import { newPassword } from "@/lib/password-change";
import { clearLoginFailures, clientIpFromHeaders, lockoutMinutesLeft, recordLoginFailure } from "@/lib/security-events";

/**
 * Changes the signed-in person's own password. The current password is required, so an unlocked
 * phone or a stolen session is not enough, and wrong guesses count towards the sign-in lockout.
 * Every session is ended and this browser gets a fresh one.
 */
export async function POST(request: Request) {
  return withUser(
    async (user) => {
      if (user.trialKind === "guest") {
        return fail("A guest trial has no password. Register to choose one.", 403);
      }
      const body = await readBody(request);
      const { current, next } = newPassword(body);
      const ip = clientIpFromHeaders(request.headers);

      const [row] = await db.select({ passwordHash: users.passwordHash }).from(users).where(eq(users.id, user.id)).limit(1);
      if (!row) return fail("You must be signed in.", 401);

      // No await between these two checks, so parallel requests can't slip past the lockout.
      const locked = lockoutMinutesLeft(user.email);
      if (locked) return fail(`Too many wrong passwords. Try again in ${locked} minute(s).`, 429);
      if (!verifyPassword(current, row.passwordHash)) {
        recordLoginFailure(user.email, ip);
        return fail("Your current password is not right.", 403);
      }

      const changed = await db.transaction(async (tx) => {
        // Matching the old hash means two changes at once can't overwrite each other.
        const updated = await tx
          .update(users)
          .set({ passwordHash: hashPassword(next) })
          .where(and(eq(users.id, user.id), eq(users.passwordHash, row.passwordHash)))
          .returning({ id: users.id });
        if (!updated.length) return false;
        await tx.delete(sessions).where(eq(sessions.userId, user.id));
        return true;
      });
      if (!changed) return fail("Your password was just changed somewhere else. Sign in again.", 409);

      clearLoginFailures(user.email);
      await createSession(user.id);
      if (user.role === "admin") {
        // The password is already changed, so a logging problem must not look like a failure.
        await audit(user, ip, "user.password", { type: "user", id: user.id, label: user.email }).catch((error) =>
          console.error("[password] audit failed", error),
        );
      }
      return json({ ok: true });
    },
    { allowTrialExpired: true },
  );
}
