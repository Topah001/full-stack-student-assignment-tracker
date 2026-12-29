import { eq } from "drizzle-orm";
import { after } from "next/server";
import { db } from "@/db";
import { users } from "@/db/schema";
import { fail, json, readBody } from "@/lib/api";
import { mayAsk, mayMail } from "@/lib/mail-limits";
import { appUrl, mailReady, mailSecret, ownerEmail, sendMail } from "@/lib/mailer";
import { resetRecipient } from "@/lib/reset-recipient";
import { createResetToken, RESET_MINUTES } from "@/lib/reset-token";
import { clientIpFromHeaders } from "@/lib/security-events";
import { email as parseEmail, ValidationError } from "@/lib/validation";

async function sendResetLink(email: string): Promise<void> {
  const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  const to = user ? resetRecipient(user, ownerEmail) : null;
  if (!user || !to || !mayMail(user.id, { admin: user.role === "admin" })) return;
  // The token sits after "#", which browsers never send, so it stays out of server logs.
  const link = `${appUrl}/reset#${createResetToken(user, mailSecret)}`;
  await sendMail({
    to,
    subject: "Reset your StudyForge password",
    text: [
      "Hello,",
      "",
      `Someone asked to reset the password for the StudyForge account ${user.email}.`,
      "",
      "To choose a new password, open this link:",
      link,
      "",
      `It works once, for ${RESET_MINUTES} minutes.`,
      "",
      "If this wasn't you, ignore this email. Your password has not changed.",
      "",
      "StudyForge",
    ].join("\n"),
  });
}

/** Always gives the same answer, straight away, so it can't be used to find out who has an account. */
export async function POST(request: Request) {
  if (!mailReady) return fail("Password reset emails are not set up on this site yet.", 503);
  let email: string;
  try {
    email = parseEmail((await readBody(request)).email);
  } catch (error) {
    return fail(error instanceof ValidationError ? error.message : "Invalid request.");
  }
  // Counted for every request, so this answer says nothing about the account either.
  if (!mayAsk(clientIpFromHeaders(request.headers))) return fail("Too many reset requests from this network. Try again in an hour.", 429);
  after(() => sendResetLink(email).catch((error) => console.error("[forgot]", error)));
  return json({ ok: true });
}
