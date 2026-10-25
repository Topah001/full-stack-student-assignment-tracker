import { desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { adminAuditLogs, users } from "@/db/schema";
import { requireAdminPage } from "@/lib/admin";
import { AdminBroadcast, type BroadcastRow } from "@/components/admin-broadcast";

export const dynamic = "force-dynamic";

export default async function AdminBroadcastPage() {
  await requireAdminPage();

  const rows = await db
    .select()
    .from(adminAuditLogs)
    .where(eq(adminAuditLogs.action, "broadcast.send"))
    .orderBy(desc(adminAuditLogs.createdAt))
    .limit(50);

  const [counts] = await db
    .select({
      all: sql<number>`(count(*) filter (where ${users.status} = 'active'))::int`,
      students: sql<number>`(count(*) filter (where ${users.status} = 'active' and ${users.role} = 'student'))::int`,
      admins: sql<number>`(count(*) filter (where ${users.status} = 'active' and ${users.role} = 'admin'))::int`,
    })
    .from(users);

  const history: BroadcastRow[] = rows.map((r) => ({
    id: r.id,
    title: r.targetLabel,
    body: String(r.details.body ?? ""),
    audience: String(r.details.audience ?? "students"),
    recipients: Number(r.details.recipients ?? 0),
    href: String(r.details.href ?? "/dashboard"),
    actorEmail: r.actorEmail,
    createdAt: r.createdAt.toISOString(),
  }));

  return (
    <div className="space-y-5">
      <header>
        <h2 className="text-xl font-bold tracking-tight text-slate-900">Announcements</h2>
        <p className="mt-1 text-sm text-slate-600">
          Reach every student at once: exam timetable changes, maintenance windows, campus closures. Suspended accounts are skipped.
        </p>
      </header>
      <AdminBroadcast initialHistory={history} audienceCounts={{ all: counts?.all ?? 0, students: counts?.students ?? 0, admins: counts?.admins ?? 0 }} />
    </div>
  );
}
