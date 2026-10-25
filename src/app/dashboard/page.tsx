import Link from "next/link";
import { and, asc, desc, eq, gt, sql } from "drizzle-orm";
import { db } from "@/db";
import { assignments, courses, notes, quizAttempts, quizzes, reminders } from "@/db/schema";
import { LocalTime } from "@/components/local-time";
import { getSessionUser } from "@/lib/auth";
import { listNotifications, syncDeadlineNotifications } from "@/lib/notifications";
import { OverviewBoard } from "@/components/overview";
import type { AssignmentRow } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const user = await getSessionUser();
  if (!user) return null;

  await syncDeadlineNotifications(user.id);

  const rows = await db
    .select({ assignment: assignments, courseName: courses.name, courseCode: courses.code, courseColor: courses.color })
    .from(assignments)
    .leftJoin(courses, eq(courses.id, assignments.courseId))
    .where(eq(assignments.userId, user.id))
    .orderBy(asc(assignments.dueAt), desc(assignments.createdAt));

  const list: AssignmentRow[] = rows.map((r) => ({
    ...r.assignment,
    course: r.courseName ? { name: r.courseName, code: r.courseCode, color: r.courseColor } : null,
  }));

  const now = Date.now();
  const weekAhead = now + 7 * 24 * 60 * 60 * 1000;
  const open = list.filter((a) => a.status === "todo" || a.status === "in_progress");
  const completed = list.filter((a) => a.status === "submitted" || a.status === "graded");
  const overdue = open.filter((a) => a.dueAt && new Date(a.dueAt).getTime() < now);
  const dueThisWeek = open.filter((a) => a.dueAt && new Date(a.dueAt).getTime() <= weekAhead);
  const hoursLeft = open.reduce((sum, a) => sum + (1 - a.progress / 100) * a.estimatedHours, 0);

  const [noteCount] = await db.select({ count: sql<number>`count(*)::int` }).from(notes).where(eq(notes.userId, user.id));
  const [quizCount] = await db.select({ count: sql<number>`count(*)::int` }).from(quizzes).where(eq(quizzes.userId, user.id));
  const attempts = await db
    .select({ score: quizAttempts.score, total: quizAttempts.total })
    .from(quizAttempts)
    .where(eq(quizAttempts.userId, user.id));

  const courseRows = await db
    .select({
      code: courses.code,
      name: courses.name,
      color: courses.color,
      total: sql<number>`count(${assignments.id})::int`,
      open: sql<number>`count(case when ${assignments.status} in ('todo','in_progress') then 1 end)::int`,
      avg: sql<number>`coalesce(round(avg(case when ${assignments.status} in ('todo','in_progress') then ${assignments.progress} end)),0)::int`,
    })
    .from(courses)
    .leftJoin(assignments, eq(assignments.courseId, courses.id))
    .where(eq(courses.userId, user.id))
    .groupBy(courses.id)
    .orderBy(asc(courses.code));

  const notifications = await listNotifications(user.id, 12);
  const recall = attempts.length
    ? Math.round(
        (attempts.reduce((sum, a) => sum + (a.total ? a.score / a.total : 0), 0) / attempts.length) * 100,
      )
    : 0;

  const upcoming = open.slice(0, 6);

  const nextReminders = await db
    .select()
    .from(reminders)
    .where(and(eq(reminders.userId, user.id), eq(reminders.done, false), gt(reminders.startsAt, new Date())))
    .orderBy(asc(reminders.startsAt))
    .limit(4);

  return (
    <div className="space-y-6">
      <div className="card animate-fade-up relative overflow-hidden p-6">
        <div className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-indigo-300/25 blur-3xl" />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-indigo-600">
              {new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}
            </p>
            <h2 className="mt-1 text-2xl font-black tracking-tight text-slate-900 sm:text-3xl">
              Hey {user.name.split(" ")[0]}, {overdue.length ? "you've got overdue work" : "you're on track"}.
            </h2>
            <p className="mt-1.5 max-w-2xl text-sm text-slate-600">
              {open.length
                ? `${open.length} open task${open.length === 1 ? "" : "s"} · ~${Math.round(hoursLeft)}h of estimated work left · ${dueThisWeek.length} due within a week.`
                : "Everything is submitted. Drop a new lecture into Notes and let StudyForge build you a practice test."}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/dashboard/notes" className="btn-primary">
              ✎ Summarise notes
            </Link>
            <Link href="/dashboard/assignments" className="btn-secondary">
              ▤ Add assignment
            </Link>
          </div>
        </div>
      </div>

      {nextReminders.length ? (
        <section className="card animate-fade-up p-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="section-title">On your calendar</h2>
              <p className="muted">Pulled from your inbox and reminder notebook.</p>
            </div>
            <Link href="/dashboard/email" className="btn-secondary btn-sm">
              Open notebook
            </Link>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {nextReminders.map((reminder) => (
              <Link
                key={reminder.id}
                href="/dashboard/email"
                className="rounded-xl border border-slate-200 bg-white p-3.5 transition hover:border-indigo-300 hover:shadow-sm"
              >
                <p className="text-[11px] font-bold uppercase tracking-wide text-indigo-600">
                  {reminder.kind} · <LocalTime iso={reminder.startsAt.toISOString()} />
                </p>
                <p className="mt-1 line-clamp-2 text-sm font-semibold text-slate-900">{reminder.title}</p>
                {reminder.location ? <p className="mt-1 truncate text-xs text-slate-500">📍 {reminder.location}</p> : null}
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      <OverviewBoard
        stats={{
          total: list.length,
          open: open.length,
          completed: completed.length,
          overdue: overdue.length,
          dueThisWeek: dueThisWeek.length,
          completion: list.length ? Math.round((completed.length / list.length) * 100) : 0,
          avgProgress: open.length ? Math.round(open.reduce((s, a) => s + a.progress, 0) / open.length) : 0,
          noteCount: noteCount?.count ?? 0,
          quizCount: quizCount?.count ?? 0,
          attemptCount: attempts.length,
          recall,
          hoursLeft: Math.round(hoursLeft),
        }}
        upcoming={upcoming}
        workload={courseRows.map((row) => ({
          code: row.code,
          name: row.name,
          color: row.color,
          open: row.open,
          total: row.total,
          avgProgress: row.avg,
        }))}
        notifications={notifications.map((n) => ({
          id: n.id,
          type: n.type,
          title: n.title,
          body: n.body,
          href: n.href,
          read: n.read,
          createdAt: n.createdAt.toISOString(),
        }))}
      />
    </div>
  );
}


