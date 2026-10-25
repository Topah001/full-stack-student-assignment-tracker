"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/client";
import { Spinner, useToast } from "@/components/ui";

export function SettingsForm({
  user,
}: {
  user: { name: string; email: string; institution: string; program: string };
}) {
  const toast = useToast();
  const router = useRouter();
  const [form, setForm] = useState(user);
  const [saving, setSaving] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      await api("/api/auth/me", { method: "PATCH", json: form });
      toast.push("Profile saved");
      router.refresh();
    } catch (err) {
      toast.push(err instanceof Error ? err.message : "Save failed", "error");
    } finally {
      setSaving(false);
    }
  };

  const signOut = async () => {
    await api("/api/auth/logout", { method: "POST" }).catch(() => null);
    router.push("/login");
    router.refresh();
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[1.2fr_1fr]">
      <form onSubmit={submit} className="card space-y-4 p-6">
        <div>
          <h3 className="section-title">Profile</h3>
          <p className="muted">Used across your dashboard greeting and reports.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="sName">
              Full name
            </label>
            <input id="sName" className="input" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} required />
          </div>
          <div>
            <label className="label" htmlFor="sEmail">
              Email
            </label>
            <input id="sEmail" className="input bg-slate-50" value={form.email} disabled />
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="sInstitution">
              Institution
            </label>
            <input id="sInstitution" className="input" value={form.institution} onChange={(e) => setForm((f) => ({ ...f, institution: e.target.value }))} />
          </div>
          <div>
            <label className="label" htmlFor="sProgram">
              Programme
            </label>
            <input id="sProgram" className="input" value={form.program} onChange={(e) => setForm((f) => ({ ...f, program: e.target.value }))} />
          </div>
        </div>
        <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
          <button type="button" onClick={signOut} className="btn-secondary">
            Sign out
          </button>
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving ? <Spinner /> : null} Save profile
          </button>
        </div>
      </form>

      <div className="space-y-5">
        <section className="card p-6">
          <h3 className="section-title">How the engine works</h3>
          <ul className="mt-3 space-y-2.5 text-sm text-slate-600">
            <li>
              <span className="font-semibold text-slate-800">Summaries</span> use extractive scoring: sentence
              importance is weighted by concept frequency and position, so the top sentences become your summary.
            </li>
            <li>
              <span className="font-semibold text-slate-800">Tests</span> are synthesised from definitions, cloze
              deletions, numeric facts and key claims in your notes. Short answers are graded on key-term coverage.
            </li>
            <li>
              <span className="font-semibold text-slate-800">Notifications</span> fire on 25/50/75/100% progress
              milestones, status changes, quiz scores and deadline proximity.
            </li>
          </ul>
        </section>

        <section className="card p-6">
          <h3 className="section-title">Study loop</h3>
          <ol className="mt-3 space-y-3 text-sm text-slate-600">
            {["Upload a lecture", "Read the summary + key points", "Take the generated test", "Watch a matched lesson for anything you missed"].map(
              (step, index) => (
                <li key={step} className="flex items-start gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-cyan-400 text-[11px] font-bold text-white">
                    {index + 1}
                  </span>
                  {step}
                </li>
              ),
            )}
          </ol>
        </section>
      </div>
    </div>
  );
}
