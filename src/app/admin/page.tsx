import Link from "next/link";
import { desc, gt, sql } from "drizzle-orm";
import { db } from "@/db";
import { adminAuditLogs, assignments, users } from "@/db/schema";
import { requireAdminPage } from "@/lib/admin";
import { securitySnapshot } from "@/lib/security-events";
import { actionMeta, eventMeta } from "@/lib/admin-labels";
import { initials, relativeTime, STATUS_META } from "@/lib/format";

export const dynamic = "force-dynamic";

const DAY = 86_400_000;

export default async function AdminOverviewPage() {
  const admin = await requireAdminPage();
  const weekAgo = new Date(Date.now() - 7 * DAY).toISOString();

  const [u] = await db
    .select({
      total: sql<number>`count(*)::int`,
      students: sql<number>`(count(*) filter (where ${users.role} = 'student'))::int`,
      admins: sql<number>`(count(*) filter (where ${users.role} = 'admin'))::int`,
      suspended: sql<number>`(count(*) filter (where ${users.status} = 'suspended'))::int`,
      newThisWeek: sql<number>`(count(*) filter (where ${users.createdAt} > ${weekAgo}::timestamptz))::int`,
      activeThisWeek: sql<number>`(count(*) filter (where ${users.lastLoginAt} > ${weekAgo}::timestamptz))::int`,
    })
    .from(users);

  const contentResult = await db.execute(sql`
    select
      (select count(*) from assignments)::int as assignments,
      (select count(*) from notes)::int as notes,
      (select count(*) from quizzes)::int as quizzes,
      (select count(*) from quiz_attempts)::int as attempts,
      (select count(*) from emails)::int as emails,
      (select count(*) from reminders)::int as reminders,
      (select count(distinct user_id) from sessions where expires_at > now())::int as online
  `);
  const content = (contentResult.rows[0] ?? {}) as Record<string, number>;

  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  start.setTime(start.getTime() - 13 * DAY);
  const signupRows = await db
    .select({
      day: sql<string>`to_char(date_trunc('day', ${users.createdAt} at time zone 'UTC'), 'YYYY-MM-DD')`,
      n: sql<number>`count(*)::int`,
    })
    .from(users)
    .where(gt(users.createdAt, start))
    .groupBy(sql`1`);
  const byDay = new Map(signupRows.map((r) => [r.day, r.n]));
  const days = Array.from({ length: 14 }, (_, i) => {
    const d = new Date(start.getTime() + i * DAY);
    const key = d.toISOString().slice(0, 10);
    return { key, label: d.toLocaleDateString("en-US", { weekday: "narrow", timeZone: "UTC" }), date: d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }), n: byDay.get(key) ?? 0 };
  });
  const maxDay = Math.max(1, ...days.map((d) => d.n));

  const pipeline = await db
    .select({ status: assignments.status, n: sql<number>`count(*)::int` })
    .from(assignments)
    .groupBy(assignments.status);
  const pipelineTotal = pipeline.reduce((s, p) => s + p.n, 0) || 1;

  const recentUsers = await db
    .select({ id: users.id, name: users.name, email: users.email, role: users.role, status: users.status, createdAt: users.createdAt })
    .from(users)
    .orderBy(desc(users.createdAt))
    .limit(6);
  const recentAudit = await db.select().from(adminAuditLogs).orderBy(desc(adminAuditLogs.createdAt)).limit(6);

  const security = securitySnapshot(0);
  const securityEntries = Object.entries(security.last24h).sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0));
  const blocked24h = securityEntries.reduce((s, [, n]) => s + (n ?? 0), 0);

  const cards = [
    { label: "Total accounts", value: u.total, hint: `${u.students} students · ${u.admins} admins`, icon: "👥", tone: "from-indigo-500 to-violet-600" },
    { label: "Active this week", value: u.activeThisWeek, hint: `${content.online ?? 0} with a live session now`, icon: "⚡", tone: "from-emerald-500 to-teal-600" },
    { label: "New this week", value: u.newThisWeek, hint: `${u.suspended} suspended account(s)`, icon: "✨", tone: "from-sky-500 to-cyan-500" },
    { label: "Threats blocked · 24h", value: blocked24h, hint: `${security.bans.length} IP ban(s) active`, icon: "🛡", tone: "from-rose-500 to-amber-500" },
  ];

  return (
    <div className="space-y-6">
      <div className="card animate-fade-up relative overflow-hidden p-6">
        <div className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-amber-300/25 blur-3xl" />
        <p className="text-xs font-semibold uppercase tracking-wide text-rose-600">Platform overview</p>
        <h2 className="mt-1 text-2xl font-black tracking-tight text-slate-900">Welcome, {admin.name.split(" ")[0]}.</h2>
        <p className="mt-1.5 max-w-2xl text-sm text-slate-600">
          {u.students} students have tracked {content.assignments ?? 0} assignments, analysed {content.notes ?? 0} note sets and taken{" "}
          {content.attempts ?? 0} practice tests. {blocked24h ? `The security layer blocked ${blocked24h} suspicious request(s) in the last 24 hours.` : "No suspicious traffic in the last 24 hours."}
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => (
          <div key={card.label} className="card animate-fade-up p-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{card.label}</p>
                <p className="mt-2 text-3xl font-black tracking-tight text-slate-900">{card.value}</p>
              </div>
              <span className={`flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br ${card.tone} text-sm text-white shadow-md`}>{card.icon}</span>
            </div>
            <p className="mt-3 text-xs text-slate-500">{card.hint}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <section className="card animate-fade-up p-5">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="section-title">Sign-ups · last 14 days</h3>
              <p className="muted">New accounts per day (UTC).</p>
            </div>
            <span className="badge bg-indigo-50 text-indigo-700">{days.reduce((s, d) => s + d.n, 0)} total</span>
          </div>
          <div className="mt-5 flex h-40 items-end gap-1.5">
            {days.map((d) => (
              <div key={d.key} className="group flex flex-1 flex-col items-center gap-1.5" title={`${d.date}: ${d.n} sign-up(s)`}>
                <span className="text-[10px] font-semibold text-slate-500 opacity-0 transition group-hover:opacity-100">{d.n}</span>
                <div
                  className={`w-full rounded-t-md ${d.n ? "bg-gradient-to-t from-indigo-500 to-cyan-400" : "bg-slate-100"}`}
                  style={{ height: `${Math.max(4, (d.n / maxDay) * 120)}px` }}
                />
                <span className="text-[10px] text-slate-400">{d.label}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="card animate-fade-up p-5">
          <h3 className="section-title">Platform content</h3>
          <p className="muted">Everything students have created.</p>
          <div className="mt-4 grid grid-cols-3 gap-2">
            {[
              ["Assignments", content.assignments],
              ["Note sets", content.notes],
              ["Tests", content.quizzes],
              ["Attempts", content.attempts],
              ["Emails read", content.emails],
              ["Reminders", content.reminders],
            ].map(([label, value]) => (
              <div key={label as string} className="rounded-xl bg-slate-50 px-2 py-3 text-center">
                <p className="text-lg font-bold text-slate-900">{value ?? 0}</p>
                <p className="text-[11px] text-slate-500">{label}</p>
              </div>
            ))}
          </div>
          <div className="mt-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Assignment pipeline</p>
            <div className="mt-2 flex h-3 overflow-hidden rounded-full bg-slate-100">
              {pipeline.map((p) => (
                <div key={p.status} className={STATUS_META[p.status]?.dot ?? "bg-slate-400"} style={{ width: `${(p.n / pipelineTotal) * 100}%` }} title={`${STATUS_META[p.status]?.label ?? p.status}: ${p.n}`} />
              ))}
            </div>
            <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-500">
              {pipeline.map((p) => (
                <span key={p.status} className="flex items-center gap-1.5">
                  <span className={`h-2 w-2 rounded-full ${STATUS_META[p.status]?.dot ?? "bg-slate-400"}`} />
                  {STATUS_META[p.status]?.label ?? p.status} {p.n}
                </span>
              ))}
            </div>
          </div>
        </section>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="card animate-fade-up p-5">
          <div className="flex items-center justify-between">
            <h3 className="section-title">Security · 24h</h3>
            <Link href="/admin/security" className="btn-secondary btn-sm">Monitor</Link>
          </div>
          <div className="mt-4 space-y-2">
            {securityEntries.length === 0 ? (
              <p className="rounded-xl bg-emerald-50 px-3 py-4 text-sm text-emerald-700">✓ All quiet. No blocked requests recorded since the server started.</p>
            ) : (
              securityEntries.slice(0, 6).map(([type, n]) => (
                <div key={type} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs">
                  <span className={`badge ${eventMeta(type).tone}`}>{eventMeta(type).label}</span>
                  <span className="font-bold text-slate-700">{n}</span>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="card animate-fade-up p-5">
          <div className="flex items-center justify-between">
            <h3 className="section-title">Newest accounts</h3>
            <Link href="/admin/users" className="btn-secondary btn-sm">All users</Link>
          </div>
          <div className="mt-4 space-y-2.5">
            {recentUsers.map((user) => (
              <div key={user.id} className="flex items-center gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-indigo-400 to-violet-500 text-[11px] font-bold text-white">{initials(user.name)}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-slate-800">{user.name}</p>
                  <p className="truncate text-[11px] text-slate-500">{user.email}</p>
                </div>
                <div className="text-right">
                  {user.status === "suspended" ? <span className="badge bg-rose-50 text-rose-700">Suspended</span> : user.role === "admin" ? <span className="badge bg-amber-50 text-amber-700">Admin</span> : null}
                  <p className="text-[10px] text-slate-400">{relativeTime(user.createdAt)}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="card animate-fade-up p-5">
          <div className="flex items-center justify-between">
            <h3 className="section-title">Recent admin activity</h3>
            <Link href="/admin/audit" className="btn-secondary btn-sm">Audit log</Link>
          </div>
          <div className="mt-4 space-y-2.5">
            {recentAudit.length === 0 ? (
              <p className="text-sm text-slate-500">No admin actions yet.</p>
            ) : (
              recentAudit.map((entry) => {
                const meta = actionMeta(entry.action);
                return (
                  <div key={entry.id} className="flex items-start gap-2.5">
                    <span className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs ${meta.tone}`}>{meta.icon}</span>
                    <div className="min-w-0">
                      <p className="text-sm text-slate-800">
                        <span className="font-medium">{meta.label}</span>
                        {entry.targetLabel ? <span className="text-slate-500"> · {entry.targetLabel}</span> : null}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {entry.actorEmail} · {relativeTime(entry.createdAt)}
                      </p>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
