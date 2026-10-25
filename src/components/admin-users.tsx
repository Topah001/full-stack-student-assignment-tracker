"use client";

import { useMemo, useState } from "react";
import { api } from "@/lib/client";
import { initials, relativeTime, STATUS_META } from "@/lib/format";
import { trialChipText, trialStatus } from "@/lib/trial";
import { EmptyState, Modal, Spinner, useToast } from "@/components/ui";

export type AdminUserRow = {
  id: string;
  email: string;
  name: string;
  role: string;
  status: string;
  institution: string;
  program: string;
  createdAt: string;
  lastLoginAt: string | null;
  trialKind: string;
  trialEndsAt: string | null;
  assignments: number;
  notes: number;
  sessions: number;
};

type UserDetail = {
  user: AdminUserRow;
  stats: {
    assignments: number;
    openAssignments: number;
    notes: number;
    quizzes: number;
    attempts: number;
    avgScore: number;
    emails: number;
    reminders: number;
    sessions: number;
  };
  recentAssignments: { id: string; title: string; status: string; progress: number }[];
  recentNotes: { id: string; title: string; wordCount: number }[];
  lockedMinutes: number;
};

type Action = "promote" | "demote" | "suspend" | "reactivate" | "signout" | "unlock";

const OPTIMISTIC: Record<Action, (u: AdminUserRow) => AdminUserRow> = {
  promote: (u) => ({ ...u, role: "admin" }),
  demote: (u) => ({ ...u, role: "student" }),
  suspend: (u) => ({ ...u, status: "suspended", sessions: 0 }),
  reactivate: (u) => ({ ...u, status: "active" }),
  signout: (u) => ({ ...u, sessions: 0 }),
  unlock: (u) => u,
};

function RoleBadge({ role }: { role: string }) {
  return role === "admin" ? (
    <span className="badge bg-amber-50 text-amber-700 ring-1 ring-amber-100">🛡 Admin</span>
  ) : (
    <span className="badge bg-slate-100 text-slate-600">Student</span>
  );
}

function StatusBadge({ status }: { status: string }) {
  return status === "suspended" ? (
    <span className="badge bg-rose-50 text-rose-700">⛔ Suspended</span>
  ) : (
    <span className="badge bg-emerald-50 text-emerald-700">● Active</span>
  );
}

export function AdminUsers({ initialUsers, currentAdminId }: { initialUsers: AdminUserRow[]; currentAdminId: string }) {
  const toast = useToast();
  const [users, setUsers] = useState(initialUsers);
  const [query, setQuery] = useState("");
  const [role, setRole] = useState("all");
  const [status, setStatus] = useState("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<UserDetail | null>(null);
  const [busy, setBusy] = useState<Action | "delete" | null>(null);
  const [reason, setReason] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmEmail, setConfirmEmail] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return users
      .filter((u) => (role === "all" ? true : u.role === role))
      .filter((u) => (status === "all" ? true : u.status === status))
      .filter((u) => (q ? `${u.name} ${u.email} ${u.program} ${u.institution}`.toLowerCase().includes(q) : true));
  }, [users, query, role, status]);

  const counts = useMemo(
    () => ({
      total: users.length,
      admins: users.filter((u) => u.role === "admin").length,
      suspended: users.filter((u) => u.status === "suspended").length,
      online: users.filter((u) => u.sessions > 0).length,
    }),
    [users],
  );

  const open = async (user: AdminUserRow) => {
    setSelectedId(user.id);
    setDetail(null);
    setReason("");
    setConfirmDelete(false);
    setConfirmEmail("");
    try {
      setDetail(await api<UserDetail>(`/api/admin/users/${user.id}`));
    } catch (err) {
      toast.push(err instanceof Error ? err.message : "Could not load account", "error");
      setSelectedId(null);
    }
  };

  const close = () => {
    setSelectedId(null);
    setDetail(null);
  };

  const act = async (action: Action) => {
    if (!detail) return;
    const id = detail.user.id;
    const prevUsers = users;
    const prevDetail = detail;
    setUsers((list) => list.map((u) => (u.id === id ? OPTIMISTIC[action](u) : u)));
    setDetail((d) =>
      d
        ? {
            ...d,
            user: OPTIMISTIC[action](d.user),
            lockedMinutes: action === "unlock" ? 0 : d.lockedMinutes,
            stats: action === "signout" || action === "suspend" ? { ...d.stats, sessions: 0 } : d.stats,
          }
        : d,
    );
    setBusy(action);
    try {
      const res = await api<{ message: string }>(`/api/admin/users/${id}`, {
        method: "PATCH",
        json: { action, reason: action === "suspend" ? reason : undefined },
      });
      toast.push(res.message);
      if (action === "suspend") setReason("");
    } catch (err) {
      setUsers(prevUsers);
      setDetail(prevDetail);
      toast.push(err instanceof Error ? err.message : "Action failed", "error");
    } finally {
      setBusy(null);
    }
  };

  // Deletion is deliberately NOT optimistic: it is irreversible, so we wait for the server.
  const remove = async () => {
    if (!detail) return;
    const target = detail.user;
    setBusy("delete");
    try {
      await api(`/api/admin/users/${target.id}`, { method: "DELETE", json: { confirmEmail } });
      setUsers((list) => list.filter((u) => u.id !== target.id));
      close();
      toast.push(`${target.email} and all their data were permanently deleted`, "info");
    } catch (err) {
      toast.push(err instanceof Error ? err.message : "Delete failed", "error");
    } finally {
      setBusy(null);
    }
  };

  const isSelf = detail?.user.id === currentAdminId;

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-4">
        {[
          ["Accounts", counts.total, "text-slate-900"],
          ["Admins", counts.admins, "text-amber-600"],
          ["Signed in now", counts.online, "text-emerald-600"],
          ["Suspended", counts.suspended, "text-rose-600"],
        ].map(([label, value, tone]) => (
          <div key={label as string} className="card px-4 py-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{label}</p>
            <p className={`text-2xl font-black tracking-tight ${tone}`}>{value}</p>
          </div>
        ))}
      </div>

      <div className="card flex flex-wrap items-center gap-2 p-3">
        <input
          className="input min-w-[220px] flex-1 py-2 text-xs"
          placeholder="Search by name, email or programme…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <select className="input w-auto py-2 text-xs" value={role} onChange={(e) => setRole(e.target.value)} aria-label="Filter by role">
          <option value="all">All roles</option>
          <option value="student">Students</option>
          <option value="admin">Admins</option>
        </select>
        <select className="input w-auto py-2 text-xs" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status">
          <option value="all">Any status</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
        </select>
        <span className="px-1 text-xs text-slate-500">{filtered.length} shown</span>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon="👥"
          title="No accounts match"
          description="Try a different search term or clear the filters."
          action={
            <button className="btn-secondary" onClick={() => { setQuery(""); setRole("all"); setStatus("all"); }}>
              Reset filters
            </button>
          }
        />
      ) : (
        <>
          <div className="card hidden overflow-hidden md:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50/70 text-[11px] uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">Account</th>
                  <th className="px-4 py-3 font-semibold">Role</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Activity</th>
                  <th className="px-4 py-3 font-semibold">Last sign-in</th>
                  <th className="px-4 py-3 font-semibold">Joined</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((user) => (
                  <tr key={user.id} className={`transition hover:bg-slate-50/60 ${user.status === "suspended" ? "opacity-70" : ""}`}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-indigo-400 to-violet-500 text-[11px] font-bold text-white">
                          {initials(user.name)}
                          {user.sessions > 0 ? <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-white" /> : null}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate font-medium text-slate-900">
                            {user.name}
                            {user.id === currentAdminId ? <span className="ml-1.5 text-[10px] font-semibold text-indigo-600">(you)</span> : null}
                          </p>
                          <p className="truncate text-xs text-slate-500">{user.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3"><RoleBadge role={user.role} /></td>
                    <td className="px-4 py-3">
                      <StatusBadge status={user.status} />
                      {(() => {
                        const trial = trialStatus({
                          role: user.role,
                          trialKind: user.trialKind,
                          trialEndsAt: user.trialEndsAt ? new Date(user.trialEndsAt) : null,
                        });
                        if (!trial.bounded) return null;
                        return (
                          <p
                            className={`mt-1 text-[11px] ${
                              trial.expired ? "font-semibold text-rose-600" : trial.soon ? "font-semibold text-amber-600" : "text-slate-400"
                            }`}
                          >
                            ⏳ {trialChipText(trial)}
                          </p>
                        );
                      })()}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {user.assignments} tasks · {user.notes} notes
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{user.lastLoginAt ? relativeTime(user.lastLoginAt) : <span className="text-slate-400">Never</span>}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{relativeTime(user.createdAt)}</td>
                    <td className="px-4 py-3 text-right">
                      <button onClick={() => open(user)} className="btn-secondary btn-sm">Manage</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="space-y-3 md:hidden">
            {filtered.map((user) => (
              <button key={user.id} onClick={() => open(user)} className="card flex w-full items-center gap-3 p-4 text-left">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-indigo-400 to-violet-500 text-xs font-bold text-white">{initials(user.name)}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-slate-900">{user.name}</span>
                  <span className="block truncate text-xs text-slate-500">{user.email}</span>
                  <span className="mt-1.5 flex flex-wrap gap-1.5">
                    <RoleBadge role={user.role} />
                    <StatusBadge status={user.status} />
                  </span>
                </span>
                <span className="text-slate-400">›</span>
              </button>
            ))}
          </div>
        </>
      )}

      <Modal open={selectedId !== null} onClose={close} title="Manage account" description="Changes take effect immediately and are recorded in the audit log." wide>
        {!detail ? (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500">
            <Spinner /> Loading account…
          </div>
        ) : (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-4">
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-400 to-violet-500 text-lg font-bold text-white">{initials(detail.user.name)}</span>
              <div className="min-w-0 flex-1">
                <p className="text-lg font-bold text-slate-900">{detail.user.name}</p>
                <p className="text-sm text-slate-500">{detail.user.email}</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  <RoleBadge role={detail.user.role} />
                  <StatusBadge status={detail.user.status} />
                  {detail.lockedMinutes ? <span className="badge bg-indigo-50 text-indigo-700">🔒 Locked {detail.lockedMinutes} min</span> : null}
                  {isSelf ? <span className="badge bg-indigo-50 text-indigo-700">This is you</span> : null}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                ["Assignments", `${detail.stats.assignments}`, `${detail.stats.openAssignments} open`],
                ["Note sets", `${detail.stats.notes}`, `${detail.stats.quizzes} tests generated`],
                ["Test average", detail.stats.attempts ? `${detail.stats.avgScore}%` : "—", `${detail.stats.attempts} attempts`],
                ["Live sessions", `${detail.stats.sessions}`, `${detail.stats.emails} emails · ${detail.stats.reminders} reminders`],
              ].map(([label, value, hint]) => (
                <div key={label} className="rounded-xl bg-slate-50 p-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{label}</p>
                  <p className="mt-1 text-xl font-bold text-slate-900">{value}</p>
                  <p className="text-[11px] text-slate-500">{hint}</p>
                </div>
              ))}
            </div>

            <div className="grid gap-4 text-sm sm:grid-cols-2">
              <dl className="space-y-1.5 rounded-xl border border-slate-100 p-3">
                {[
                  ["Institution", detail.user.institution || "—"],
                  ["Programme", detail.user.program || "—"],
                  ["Joined", new Date(detail.user.createdAt).toLocaleString()],
                  ["Last sign-in", detail.user.lastLoginAt ? new Date(detail.user.lastLoginAt).toLocaleString() : "Never"],
                ].map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-3">
                    <dt className="text-slate-500">{k}</dt>
                    <dd className="truncate text-right font-medium text-slate-800">{v}</dd>
                  </div>
                ))}
              </dl>
              <div className="rounded-xl border border-slate-100 p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Recent work (titles only)</p>
                <ul className="mt-2 space-y-1.5">
                  {detail.recentAssignments.length === 0 && detail.recentNotes.length === 0 ? <li className="text-xs text-slate-400">No activity yet.</li> : null}
                  {detail.recentAssignments.map((a) => (
                    <li key={a.id} className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate text-slate-700">▤ {a.title}</span>
                      <span className={`badge py-0.5 ${STATUS_META[a.status]?.badge ?? ""}`}>{STATUS_META[a.status]?.label ?? a.status}</span>
                    </li>
                  ))}
                  {detail.recentNotes.map((n) => (
                    <li key={n.id} className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate text-slate-700">✎ {n.title}</span>
                      <span className="text-slate-400">{n.wordCount} words</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {isSelf ? (
              <p className="rounded-xl bg-indigo-50 p-3 text-sm text-indigo-800">
                You can&apos;t change your own role, suspend or delete yourself here. This stops an admin from accidentally locking everyone out. Ask another admin.
              </p>
            ) : (
              <div className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-slate-200 p-3">
                    <p className="text-sm font-semibold text-slate-900">Role</p>
                    <p className="mt-0.5 text-xs text-slate-500">Admins can manage every account and see the security monitor.</p>
                    {detail.user.role === "admin" ? (
                      <button className="btn-secondary btn-sm mt-3" disabled={busy !== null} onClick={() => act("demote")}>
                        {busy === "demote" ? <Spinner className="h-3.5 w-3.5" /> : "⬇"} Remove admin access
                      </button>
                    ) : (
                      <button className="btn-secondary btn-sm mt-3" disabled={busy !== null || detail.user.status !== "active"} onClick={() => act("promote")}>
                        {busy === "promote" ? <Spinner className="h-3.5 w-3.5" /> : "⬆"} Make admin
                      </button>
                    )}
                  </div>
                  <div className="rounded-xl border border-slate-200 p-3">
                    <p className="text-sm font-semibold text-slate-900">Sessions</p>
                    <p className="mt-0.5 text-xs text-slate-500">Force sign-out on every device, e.g. after a lost laptop.</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button className="btn-secondary btn-sm" disabled={busy !== null || detail.stats.sessions === 0} onClick={() => act("signout")}>
                        {busy === "signout" ? <Spinner className="h-3.5 w-3.5" /> : "⏏"} Sign out everywhere
                      </button>
                      {detail.lockedMinutes ? (
                        <button className="btn-secondary btn-sm" disabled={busy !== null} onClick={() => act("unlock")}>
                          🔓 Unlock sign-in
                        </button>
                      ) : null}
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 p-3">
                  <p className="text-sm font-semibold text-slate-900">Access</p>
                  {detail.user.status === "active" ? (
                    <>
                      <p className="mt-0.5 text-xs text-slate-500">Suspending blocks sign-in and ends all sessions immediately. Their data is kept.</p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <input className="input min-w-[200px] flex-1 py-2 text-xs" maxLength={300} placeholder="Reason (recorded in the audit log)" value={reason} onChange={(e) => setReason(e.target.value)} />
                        <button className="btn-danger btn-sm" disabled={busy !== null} onClick={() => act("suspend")}>
                          {busy === "suspend" ? <Spinner className="h-3.5 w-3.5" /> : "⛔"} Suspend
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <p className="mt-0.5 text-xs text-slate-500">This account can&apos;t sign in. Reactivating restores access to all their data.</p>
                      <button className="btn-primary btn-sm mt-3" disabled={busy !== null} onClick={() => act("reactivate")}>
                        {busy === "reactivate" ? <Spinner className="h-3.5 w-3.5" /> : "✅"} Reactivate account
                      </button>
                    </>
                  )}
                </div>

                <div className="rounded-xl border border-rose-200 bg-rose-50/40 p-3">
                  <p className="text-sm font-semibold text-rose-800">Danger zone</p>
                  {!confirmDelete ? (
                    <>
                      <p className="mt-0.5 text-xs text-rose-700/80">Permanently deletes the account with every assignment, note, test, email and reminder. This can&apos;t be undone.</p>
                      <button className="btn-danger btn-sm mt-3" onClick={() => setConfirmDelete(true)}>🗑 Delete account…</button>
                    </>
                  ) : (
                    <div className="mt-2 space-y-2">
                      <label className="block text-xs text-rose-800" htmlFor="confirmEmail">
                        Type <span className="font-mono font-semibold">{detail.user.email}</span> to confirm:
                      </label>
                      <input id="confirmEmail" className="input py-2 font-mono text-xs" autoComplete="off" value={confirmEmail} onChange={(e) => setConfirmEmail(e.target.value)} />
                      <div className="flex gap-2">
                        <button className="btn-secondary btn-sm" onClick={() => { setConfirmDelete(false); setConfirmEmail(""); }}>Cancel</button>
                        <button
                          className="btn-sm btn inline-flex bg-rose-600 text-white hover:bg-rose-700"
                          disabled={busy !== null || confirmEmail.trim().toLowerCase() !== detail.user.email}
                          onClick={remove}
                        >
                          {busy === "delete" ? <Spinner className="h-3.5 w-3.5" /> : null} Permanently delete
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
