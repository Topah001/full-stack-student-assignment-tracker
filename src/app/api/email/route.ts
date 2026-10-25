import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { emails } from "@/db/schema";
import { json, readBody, withUser } from "@/lib/api";
import { addManualEmail, clampOffset } from "@/lib/email-service";
import { text } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET() {
  return withUser(async (user) => {
    const rows = await db
      .select()
      .from(emails)
      .where(and(eq(emails.userId, user.id), eq(emails.archived, false)))
      .orderBy(desc(emails.receivedAt))
      .limit(200);
    return json({ emails: rows });
  });
}

/** Paste / forward an email for analysis. */
export async function POST(request: Request) {
  return withUser(async (user) => {
    const body = await readBody(request);
    const input = {
      fromAddress: text(body.fromAddress, "Sender", { max: 254 }),
      subject: text(body.subject, "Subject", { required: true, min: 3, max: 300 }),
      body: text(body.body, "Email body", { required: true, min: 20, max: 20_000 }),
    };
    const result = await addManualEmail(user.id, input, clampOffset(body.tzOffset));
    const [email] = await db.select().from(emails).where(eq(emails.id, result.emailId)).limit(1);
    return json({ email, reminders: result.reminders }, 201);
  });
}
