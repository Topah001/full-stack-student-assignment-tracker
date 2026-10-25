"use client";

import { useState } from "react";
import { api } from "@/lib/client";
import { relativeTime } from "@/lib/format";
import { EmptyState, Spinner, useToast } from "@/components/ui";

export type BroadcastRow = {
  id: string;
  title: string;
  body: string;
  audience: string;
  recipients: number;
  href: string;
  actorEmail: string;
  createdAt: string;
};

const AUDIENCE_LABEL: Record<string, string> = { all: "Everyone", students: "All students", admins: "Admins only" };
const LINKS = [
  ["/dashboard", "Overview"],
  ["/dashboard/assignments", "Assignments"],
  ["/dashboard/notes", "Notes"],
  ["/dashboard/tests", "Practice tests"],
  ["/dashboard/email", "Inbox & reminders"],
] as const;

export function AdminBroadcast({ initialHistory, audienceCounts }: { initialHistory: BroadcastRow[]; audienceCounts: Record<string, number> }) {
  const toast = useToast();
  const [history, setHistory] = useState(initialHistory);
  const [form, setForm] = useState({ title: "", body: "", audience: "students", href: "/dashboard" });
  const [sending, setSending] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const recipients = audienceCounts[form.audience] ?? 0;
  const valid = form.title.trim().length >= 3 && form.body.trim().length >= 5;

  const send = async () => {
    setSending(true);
    try {
      const res = await api<{ broadcastId: string; recipients: number }>("/api/admin/broadcast", { method: "POST", json: form });
      setHistory((list) => [
        { id: res.broadcastId, title: form.title.trim(), body: form.body.trim(), audience: form.audience, recipients: res.recipients, href: form.href, actorEmail: "you", createdAt: new Date().toISOString() },
        ...list,
      ]);
      toast.push(`Announcement delivered to ${res.recipients} account(s)`);
      setForm((f) => ({ ...f, title: "", body: "" }));
      setConfirming(false);
    } catch (err) {
      toast.push(err instanceof Error ? err.message : "Send failed", "error");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[1.2fr_1fr]">
      <section className="card p-5">
        <h3 className="section-title">New announcement</h3>
        <p className="muted">Delivered to each recipient&apos;s notification bell, linking wherever you choose.</p>
        <div className="mt-4 space-y-4">
          <div>
            <span className="label">Audience</span>
            <div className="grid gap-2 sm:grid-cols-3">
              {(["students", "all", "admins"] as const).map((a) => (
                <button
                  key={a}
                  type="button"
                  onClick={() => { setForm((f) => ({ ...f, audience: a })); setConfirming(false); }}
                  className={`rounded-xl border p-3 text-left transition ${form.audience === a ? "border-indigo-400 bg-indigo-50" : "border-slate-200 hover:border-slate-300"}`}
                >
                  <span className="block text-sm font-semibold text-slate-900">{AUDIENCE_LABEL[a]}</span>
                  <span className="block text-[11px] text-slate-500">{audienceCounts[a] ?? 0} active account(s)</span>
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="label" htmlFor="bTitle">Title · {form.title.length}/120</label>
            <input id="bTitle" className="input" maxLength={120} value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} placeholder="Portal maintenance Saturday 2–4am" />
          </div>
          <div>
            <label className="label" htmlFor="bBody">Message · {form.body.length}/600</label>
            <textarea id="bBody" className="input min-h-[120px] resize-y" maxLength={600} value={form.body} onChange={(e) => setForm((f) => ({ ...f, body: e.target.value }))} placeholder="StudyForge will be briefly unavailable while we upgrade the servers. Your data is safe." />
          </div>
          <div>
            <label className="label" htmlFor="bLink">Opens</label>
            <select id="bLink" className="input" value={form.href} onChange={(e) => setForm((f) => ({ ...f, href: e.target.value }))}>
              {LINKS.map(([href, label]) => <option key={href} value={href}>{label}</option>)}
            </select>
          </div>

          <div>
            <span className="label">Preview</span>
            <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-indigo-50/40 p-3">
              <span className="mt-0.5 text-base">✨</span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-slate-900">📣 {form.title || "Your title"}</span>
                <span className="mt-0.5 block whitespace-pre-wrap text-xs leading-relaxed text-slate-500">{form.body || "Your message appears here."}</span>
                <span className="mt-1 block text-[10px] uppercase tracking-wide text-slate-400">just now</span>
              </span>
            </div>
          </div>

          {!confirming ? (
            <button className="btn-primary w-full py-3" disabled={!valid || recipients === 0} onClick={() => setConfirming(true)}>
              📣 Review & send to {recipients} account(s)
            </button>
          ) : (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
              <p className="text-sm text-amber-900">
                Send to <span className="font-semibold">{recipients}</span> account(s) ({AUDIENCE_LABEL[form.audience].toLowerCase()})? This can&apos;t be unsent.
              </p>
              <div className="mt-3 flex gap-2">
                <button className="btn-secondary btn-sm" onClick={() => setConfirming(false)}>Back</button>
                <button className="btn-primary btn-sm" disabled={sending} onClick={send}>
                  {sending ? <Spinner className="h-3.5 w-3.5" /> : null} Send now
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      <section className="space-y-3">
        <h3 className="text-sm font-semibold text-slate-900">Sent announcements</h3>
        {history.length === 0 ? (
          <EmptyState icon="📣" title="Nothing sent yet" description="Announcements you send show up here with their audience and reach." />
        ) : (
          history.map((item) => (
            <article key={item.id} className="card animate-fade-up p-4">
              <div className="flex items-start justify-between gap-3">
                <p className="text-sm font-semibold text-slate-900">{item.title}</p>
                <span className="badge shrink-0 bg-indigo-50 text-indigo-700">{item.recipients} reached</span>
              </div>
              <p className="mt-1 line-clamp-3 text-xs leading-relaxed text-slate-600">{item.body}</p>
              <p className="mt-2 text-[11px] text-slate-400">
                {AUDIENCE_LABEL[item.audience] ?? item.audience} · by {item.actorEmail} · {relativeTime(item.createdAt)}
              </p>
            </article>
          ))
        )}
      </section>
    </div>
  );
}
