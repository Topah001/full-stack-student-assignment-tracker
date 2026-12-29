import { withAdmin } from "@/lib/admin";
import { fail, json } from "@/lib/api";
import { mayMail } from "@/lib/mail-limits";
import { ownerEmail, sendMail } from "@/lib/mailer";

/** Sends a test email to the owner's mailbox and says plainly what went wrong if it fails. */
export async function POST(request: Request) {
  return withAdmin(request, async () => {
    if (!mayMail("admin-test", { admin: true })) return fail("The limit is 3 tests an hour and 6 a day. Try again later.", 429);
    const result = await sendMail({
      to: ownerEmail,
      subject: "StudyForge email works",
      text: "This is a test from your StudyForge admin area. Forgotten-password emails will arrive like this one.",
    });
    return result.ok ? json({ ok: true }) : fail(result.reason, 502);
  });
}
