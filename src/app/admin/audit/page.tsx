import Link from "next/link";
import { desc, like } from "drizzle-orm";
import { db } from "@/db";
import { adminAuditLogs } from "@/db/schema";
import { requireAdminPage } from "@/lib/admin";
import { actionMeta } from "@/lib/admin-labels";
import { relativeTime } from "@/lib/format";

export const dynamic = "force-dynamic";

const FILTERS = [
  { id: "all", label: "Everything", prefix: null },
  { id: "users", label: "Account changes", prefix: "user.%" },
  { id: "security", label: "Security", prefix: "security.%" },
  { id: "broadcast", label: "Announcements", prefix: "broadcast.%" },
] as const;

function describe(details: Record<string, unknown>): string {
  const parts: string[] = [];
  if (details.reason) parts.push(`Reason: “${String(details.reason)}”`);
  if (details.recipients !== undefined) parts.push(`${details.recipients} recipient(s)`);
  if (details.audience) parts.push(`audience: ${String(details.audience)}`);
  if (details.sessionsEnded !== undefined) parts.push(`${details.sessionsEnded} session(s) ended`);
  if (details.eventsCleared !== undefined) parts.push(`${details.eventsCleared} event(s) cleared`);
  if (details.role) parts.push(`was ${String(details.role)}`);
  return parts.join(" · ");
}

export default async function AdminAuditPage({ searchParams }: { searchParams: Promise<{ filter?: string }> }) {
  await requireAdminPage();
  const { filter } = await searchParams;
  const active = FILTERS.find((f) => f.id === filter) ?? FILTERS[0];

  const base = db.select().from(adminAuditLogs);
  const rows = await (active.prefix ? base.where(like(adminAuditLogs.action, active.prefix)) : base)
    .orderBy(desc(adminAuditLogs.createdAt))
    .limit(300);

  return (
    <div className="space-y-5">
      <header>
        <h2 className="text-xl font-bold tracking-tight text-slate-900">Audit log</h2>
        <p className="mt-1 text-sm text-slate-600">
          An append-only record of every admin action: who did it, to whom, when and from which IP. Entries can&apos;t be edited or
          deleted from the portal, and they survive even when the affected account is deleted.
        </p>
      </header>

      <div className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <Link
            key={f.id}
            href={f.id === "all" ? "/admin/audit" : `/admin/audit?filter=${f.id}`}
            className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${active.id === f.id ? "bg-slate-900 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"}`}
          >
            {f.label}
          </Link>
        ))}
      </div>

      {rows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white/60 px-6 py-14 text-center">
          <p className="text-2xl">🧾</p>
          <p className="mt-2 text-sm font-semibold text-slate-800">No entries yet</p>
          <p className="mt-1 text-sm text-slate-500">Admin actions appear here as soon as they happen.</p>
        </div>
      ) : (
        <div className="card divide-y divide-slate-100">
          {rows.map((entry) => {
            const meta = actionMeta(entry.action);
            const extra = describe(entry.details);
            return (
              <div key={entry.id} className="flex flex-wrap items-start gap-3 px-4 py-3.5 sm:flex-nowrap">
                <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm ${meta.tone}`}>{meta.icon}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-slate-900">
                    <span className="font-semibold">{meta.label}</span>
                    {entry.targetLabel ? <span className="text-slate-600"> · {entry.targetLabel}</span> : null}
                  </p>
                  {extra ? <p className="mt-0.5 text-xs text-slate-500">{extra}</p> : null}
                  <p className="mt-1 text-[11px] text-slate-400">
                    by <span className="font-medium text-slate-500">{entry.actorEmail}</span> · from <span className="font-mono">{entry.ip || "unknown"}</span>
                  </p>
                </div>
                <div className="text-right text-xs text-slate-500" title={entry.createdAt.toISOString()}>
                  <p>{relativeTime(entry.createdAt)}</p>
                  <p className="text-[10px] text-slate-400">{entry.createdAt.toLocaleDateString("en-US", { month: "short", day: "numeric" })}</p>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
