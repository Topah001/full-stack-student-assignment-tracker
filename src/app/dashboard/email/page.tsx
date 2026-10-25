import { and, asc, desc, eq, gt } from "drizzle-orm";
import { db } from "@/db";
import { emails, reminders } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { EmailCenter } from "@/components/email-inbox";
import type { EmailRow, ReminderRow } from "@/lib/types";

export const dynamic = "force-dynamic";
export const metadata = { title: "Inbox & reminders · StudyForge" };

export default async function EmailPage() {
  const user = await getSessionUser();
  if (!user) return null;

  const mail = await db
    .select()
    .from(emails)
    .where(and(eq(emails.userId, user.id), eq(emails.archived, false)))
    .orderBy(desc(emails.receivedAt))
    .limit(200);

  const rems = await db
    .select()
    .from(reminders)
    .where(and(eq(reminders.userId, user.id), gt(reminders.startsAt, new Date(Date.now() - 7 * 86_400_000))))
    .orderBy(asc(reminders.startsAt))
    .limit(300);

  const emailRows: EmailRow[] = mail.map((e) => ({
    id: e.id,
    provider: e.provider,
    fromAddress: e.fromAddress,
    fromName: e.fromName,
    subject: e.subject,
    body: e.body,
    receivedAt: e.receivedAt.toISOString(),
    category: e.category,
    importance: e.importance,
    summary: e.summary,
    actionItems: e.actionItems,
    extracted: e.extracted ?? null,
  }));

  const reminderRows: ReminderRow[] = rems.map((r) => ({
    id: r.id,
    emailId: r.emailId,
    courseId: r.courseId,
    kind: r.kind,
    title: r.title,
    details: r.details,
    location: r.location,
    startsAt: r.startsAt.toISOString(),
    done: r.done,
  }));

  return (
    <div className="space-y-5">
      <header>
        <h2 className="text-xl font-bold tracking-tight text-slate-900">Inbox & reminders</h2>
        <p className="mt-1 text-sm text-slate-600">
          Every time you sign in, StudyForge reads new mail, picks out exams, lectures, deadlines and events — with the
          date, room and what you need to bring — and files them into your reminder notebook with timely notifications.
        </p>
      </header>
      <EmailCenter initialEmails={emailRows} initialReminders={reminderRows} />
    </div>
  );
}
