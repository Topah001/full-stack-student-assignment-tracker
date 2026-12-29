import { and, desc, eq, gt, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { assignments, notifications, reminders } from "@/db/schema";
import { safeHref } from "@/lib/validation";

export type NotificationInput = {
  userId: string;
  type: "deadline" | "progress" | "grade" | "quiz" | "note" | "info";
  title: string;
  body: string;
  href?: string;
  dedupeKey: string;
};

export async function pushNotifications(items: NotificationInput[]): Promise<void> {
  if (!items.length) return;
  await db
    .insert(notifications)
    .values(
      items.map((item) => ({
        userId: item.userId,
        type: item.type,
        title: item.title.slice(0, 200),
        body: item.body.slice(0, 500),
        href: safeHref(item.href),
        dedupeKey: item.dedupeKey,
      })),
    )
    .onConflictDoNothing({ target: notifications.dedupeKey });
}

const DAY = 24 * 60 * 60 * 1000;

/** Derives deadline / overdue reminders for every open assignment. */
export async function syncDeadlineNotifications(userId: string): Promise<void> {
  const rows = await db
    .select()
    .from(assignments)
    .where(and(eq(assignments.userId, userId), sql`${assignments.status} <> 'graded'`));

  const now = Date.now();
  const pending: NotificationInput[] = [];

  // Most urgent first (earliest deadline), so the cap below drops the least urgent alerts.
  const dated = rows
    .filter((row) => row.dueAt)
    .sort((a, b) => new Date(a.dueAt!).getTime() - new Date(b.dueAt!).getTime());

  for (const row of dated) {
    const due = new Date(row.dueAt!).getTime();
    const days = Math.ceil((due - now) / DAY);
    const hours = Math.round((due - now) / (60 * 60 * 1000));
    // One alert per assignment per due date, not one per hour, so logins do not pile up copies.
    const dueKey = `${row.id}:${due}`;

    if (due < now) {
      pending.push({
        userId,
        type: "deadline",
        title: `Overdue: ${row.title}`,
        body: hours > -48 ? `This was due ${Math.abs(hours)}h ago. Submit it or push the deadline.` : `Overdue by ${Math.abs(days)} day(s).`,
        href: "/dashboard/assignments",
        dedupeKey: `overdue:${dueKey}`,
      });
    } else if (days <= 0) {
      pending.push({
        userId,
        type: "deadline",
        title: `Due today: ${row.title}`,
        body: `${Math.max(1, hours)}h left and progress is at ${row.progress}%.`,
        href: "/dashboard/assignments",
        dedupeKey: `today:${dueKey}`,
      });
    } else if (days <= 3 && row.progress < 100) {
      pending.push({
        userId,
        type: "deadline",
        title: `${days} day${days === 1 ? "" : "s"} to ${row.title}`,
        body: `You're ${row.progress}% done — about ${row.estimatedHours}h of work left.`,
        href: "/dashboard/assignments",
        dedupeKey: `soon:${row.id}:${days}`,
      });
    }
  }

  await pushNotifications(pending.slice(0, 8));
  await syncReminderNotifications(userId);
}

const KIND_VERB: Record<string, string> = {
  lecture: "Time for class",
  exam: "Exam coming up",
  deadline: "Deadline approaching",
  event: "Event coming up",
  booking: "Booking reminder",
  custom: "Reminder",
};

/** "Starts soon" alerts for notebook reminders (lectures, exams, events) in the next 24h. */
export async function syncReminderNotifications(userId: string): Promise<void> {
  const now = Date.now();
  const rows = await db
    .select()
    .from(reminders)
    .where(
      and(
        eq(reminders.userId, userId),
        eq(reminders.done, false),
        gt(reminders.startsAt, new Date(now)),
        lt(reminders.startsAt, new Date(now + DAY)),
      ),
    );

  const pending: NotificationInput[] = rows.map((row) => {
    const minutes = Math.round((new Date(row.startsAt).getTime() - now) / 60000);
    const soon = minutes <= 120;
    const inText = minutes < 60 ? `in ${minutes} min` : `in ${Math.round(minutes / 60)}h`;
    return {
      userId,
      type: row.kind === "exam" || row.kind === "deadline" ? "deadline" : "info",
      title: `${soon ? "⏰ " : ""}${KIND_VERB[row.kind] ?? "Reminder"}: ${row.title}`,
      body: [inText, row.location, row.details].filter(Boolean).join(" · "),
      href: "/dashboard/email",
      dedupeKey: `rem:${row.id}:${soon ? "soon" : "24h"}`,
    };
  });

  await pushNotifications(pending.slice(0, 10));
}

export async function listNotifications(userId: string, limit = 30) {
  return db
    .select()
    .from(notifications)
    .where(eq(notifications.userId, userId))
    .orderBy(desc(notifications.createdAt))
    .limit(limit);
}
