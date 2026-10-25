"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "@/lib/client";
import { relativeTime } from "@/lib/format";
import { EVENT_META, eventMeta } from "@/lib/admin-labels";
import type { SecuritySnapshot } from "@/lib/security-events";
import { ConfirmButton, Spinner, useToast } from "@/components/ui";

export function AdminSecurity({ initial }: { initial: SecuritySnapshot }) {
  const toast = useToast();
  const [snap, setSnap] = useState(initial);
  const [live, setLive] = useState(true);
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState("all");

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      setSnap(await api<SecuritySnapshot>("/api/admin/security"));
    } catch {
      /* keep last snapshot; the next poll will retry */
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!live) return;
    const timer = setInterval(refresh, 10_000);
    return () => clearInterval(timer);
  }, [live, refresh]);

  const act = async (payload: Record<string, string>, optimistic: (s: SecuritySnapshot) => SecuritySnapshot) => {
    const previous = snap;
    setSnap(optimistic);
    try {
      const res = await api<{ message: string }>("/api/admin/security", { method: "POST", json: payload });
      toast.push(res.message);
    } catch (err) {
      setSnap(previous);
      toast.push(err instanceof Error ? err.message : "Action failed", "error");
    }
  };

  const total24h = Object.values(snap.last24h).reduce((s, n) => s + (n ?? 0), 0);
  const typesPresent = useMemo(() => Object.keys(snap.last24h).filter((t) => (snap.last24h as Record<string, number>)[t] > 0), [snap]);
  const events = snap.events.filter((e) => filter === "all" || e.type === filter);

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-4">
        {[
          ["Blocked · 24h", total24h, "text-slate-900"],
          ["Active IP bans", snap.bans.length, "text-rose-600"],
          ["Locked accounts", snap.lockouts.length, "text-indigo-600"],
          ["IPs under watch", snap.trackedIps, "text-amber-600"],
        ].map(([label, value, tone]) => (
          <div key={label as string} className="card px-4 py-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{label}</p>
            <p className={`text-2xl font-black tracking-tight ${tone}`}>{value}</p>
          </div>
        ))}
      </div>

      <div className="card flex flex-wrap items-center gap-3 p-3">
        <span className={`flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold ${live ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>
          <span className={`h-2 w-2 rounded-full ${live ? "animate-pulse bg-emerald-500" : "bg-slate-400"}`} />
          {live ? "Live · refreshes every 10s" : "Paused"}
        </span>
        <button className="btn-ghost btn-sm" onClick={() => setLive((v) => !v)}>{live ? "Pause" : "Resume"}</button>
        <button className="btn-secondary btn-sm" onClick={refresh} disabled={loading}>
          {loading ? <Spinner className="h-3.5 w-3.5" /> : "⟳"} Refresh
        </button>
        <span className="flex-1 text-right text-[11px] text-slate-400">Monitoring since {new Date(snap.startedAt).toLocaleString()} (resets when the server restarts)</span>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="card p-5">
          <h3 className="section-title">Banned IP addresses</h3>
          <p className="muted">Banned for 15 min after repeated violations (floods, probes, forged requests).</p>
          <div className="mt-3 space-y-2">
            {snap.bans.length === 0 ? (
              <p className="rounded-xl bg-slate-50 px-3 py-4 text-center text-xs text-slate-500">No IPs are banned right now.</p>
            ) : (
              snap.bans.map((ban) => (
                <div key={ban.ip} className="flex items-center gap-3 rounded-xl border border-rose-100 bg-rose-50/40 px-3 py-2">
                  <span className="font-mono text-sm font-semibold text-slate-800">{ban.ip}</span>
                  <span className="flex-1 text-xs text-slate-500">{ban.strikes} strikes · lifts {relativeTime(new Date(ban.bannedUntil))}</span>
                  <button
                    className="btn-secondary btn-sm"
                    onClick={() => act({ action: "unban", ip: ban.ip }, (s) => ({ ...s, bans: s.bans.filter((b) => b.ip !== ban.ip) }))}
                  >
                    Lift ban
                  </button>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="card p-5">
          <h3 className="section-title">Locked accounts</h3>
          <p className="muted">Locked for 15 min after 5 wrong passwords, even across different IPs.</p>
          <div className="mt-3 space-y-2">
            {snap.lockouts.length === 0 ? (
              <p className="rounded-xl bg-slate-50 px-3 py-4 text-center text-xs text-slate-500">No accounts are locked.</p>
            ) : (
              snap.lockouts.map((lock) => (
                <div key={lock.email} className="flex items-center gap-3 rounded-xl border border-indigo-100 bg-indigo-50/40 px-3 py-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-slate-800">{lock.email}</p>
                    <p className="text-xs text-slate-500">{lock.count} failures · last from {lock.ip} · unlocks {relativeTime(new Date(lock.lockedUntil))}</p>
                  </div>
                  <button
                    className="btn-secondary btn-sm"
                    onClick={() => act({ action: "unlock", email: lock.email }, (s) => ({ ...s, lockouts: s.lockouts.filter((l) => l.email !== lock.email) }))}
                  >
                    Unlock
                  </button>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      <section className="card p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="section-title">Event log</h3>
            <p className="muted">Everything the security layer blocked. Repeats from one source are grouped (×N).</p>
          </div>
          <ConfirmButton
            label="Clear log"
            prompt="Clear all events?"
            className="btn-secondary btn-sm"
            onConfirm={() => act({ action: "clear" }, (s) => ({ ...s, events: [], last24h: {} }))}
          />
        </div>

        <div className="no-scrollbar mt-3 flex gap-1.5 overflow-x-auto">
          <button onClick={() => setFilter("all")} className={`badge whitespace-nowrap ${filter === "all" ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-600"}`}>
            All · {total24h}
          </button>
          {typesPresent.map((type) => (
            <button key={type} onClick={() => setFilter(type)} className={`badge whitespace-nowrap ${filter === type ? "bg-slate-900 text-white" : eventMeta(type).tone}`}>
              {eventMeta(type).label} · {(snap.last24h as Record<string, number>)[type]}
            </button>
          ))}
        </div>

        {events.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-emerald-200 bg-emerald-50/50 px-4 py-10 text-center">
            <p className="text-2xl">🛡</p>
            <p className="mt-2 text-sm font-semibold text-emerald-800">Nothing blocked {filter === "all" ? "yet" : "of this type"}</p>
            <p className="mt-1 text-xs text-emerald-700/80">Floods, exploit probes, forged requests and failed sign-ins appear here the moment they&apos;re stopped.</p>
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="text-[11px] uppercase tracking-wide text-slate-500">
                <tr className="border-b border-slate-100">
                  <th className="py-2 pr-3 font-semibold">When</th>
                  <th className="py-2 pr-3 font-semibold">Event</th>
                  <th className="py-2 pr-3 font-semibold">Source IP</th>
                  <th className="py-2 pr-3 font-semibold">Target</th>
                  <th className="py-2 font-semibold">Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {events.map((e) => (
                  <tr key={e.id} className="align-top">
                    <td className="whitespace-nowrap py-2 pr-3 text-xs text-slate-500" title={new Date(e.at).toLocaleString()}>
                      {relativeTime(new Date(e.lastAt))}
                    </td>
                    <td className="py-2 pr-3">
                      <span className={`badge ${eventMeta(e.type).tone}`} title={EVENT_META[e.type]?.description}>
                        {eventMeta(e.type).label}
                        {e.count > 1 ? <span className="font-black">×{e.count}</span> : null}
                      </span>
                    </td>
                    <td className="py-2 pr-3 font-mono text-xs text-slate-700">{e.ip}</td>
                    <td className="max-w-[220px] truncate py-2 pr-3 font-mono text-xs text-slate-600" title={e.path}>{e.path || "—"}</td>
                    <td className="max-w-[260px] truncate py-2 text-xs text-slate-500" title={e.detail}>{e.detail || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
