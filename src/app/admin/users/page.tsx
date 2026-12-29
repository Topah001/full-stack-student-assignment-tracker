import { desc, sql } from "drizzle-orm";
import { db } from "@/db";
import { assignments, notes, sessions, users } from "@/db/schema";
import { requireAdminPage } from "@/lib/admin";
import { DEMO_PASSWORD, DEMO_STUDENT_COUNT } from "@/lib/demo-credentials";
import { isDemoMode } from "@/lib/demo-mode";
import { AdminUsers, type AdminUserRow } from "@/components/admin-users";

export const dynamic = "force-dynamic";

export default async function AdminUsersPage() {
  const admin = await requireAdminPage();

  // Plain "users"."id" on purpose: in a one-table select Drizzle writes ${users.id} as just "id",
  // which inside these subqueries means the assignment's or note's own id, so every count was 0.
  const rows = await db
    .select({
      id: users.id,
      email: users.email,
      name: users.name,
      role: users.role,
      status: users.status,
      institution: users.institution,
      program: users.program,
      createdAt: users.createdAt,
      lastLoginAt: users.lastLoginAt,
      trialKind: users.trialKind,
      trialEndsAt: users.trialEndsAt,
      assignments: sql<number>`(select count(*)::int from ${assignments} a where a.user_id = "users"."id")`,
      notes: sql<number>`(select count(*)::int from ${notes} n where n.user_id = "users"."id")`,
      sessions: sql<number>`(select count(*)::int from ${sessions} s where s.user_id = "users"."id" and s.expires_at > now())`,
    })
    .from(users)
    .orderBy(desc(users.createdAt))
    .limit(500);

  const list: AdminUserRow[] = rows.map((r) => ({
    ...r,
    createdAt: r.createdAt.toISOString(),
    lastLoginAt: r.lastLoginAt ? r.lastLoginAt.toISOString() : null,
    trialEndsAt: r.trialEndsAt ? r.trialEndsAt.toISOString() : null,
  }));

  return (
    <div className="space-y-5">
      <header>
        <h2 className="text-xl font-bold tracking-tight text-slate-900">Users</h2>
        <p className="mt-1 text-sm text-slate-600">
          Grant or remove admin access, suspend abusive accounts, force sign-outs and delete accounts. Admins see activity
          counts and titles, never the contents of a student&apos;s notes or emails.
          {isDemoMode() ? (
            <> The demo cohort ({DEMO_STUDENT_COUNT} accounts) signs in with the password <span className="font-mono font-semibold">{DEMO_PASSWORD}</span>.</>
          ) : null}
        </p>
      </header>
      <AdminUsers initialUsers={list} currentAdminId={admin.id} />
    </div>
  );
}
