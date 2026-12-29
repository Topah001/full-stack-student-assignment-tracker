"use client";

import Link from "next/link";
import { useState } from "react";
import { api } from "@/lib/client";
import { Spinner } from "@/components/ui";

const EMPTY = { current: "", next: "", repeat: "" };

export function PasswordForm({ email, guest = false }: { email: string; guest?: boolean }) {
  const [form, setForm] = useState(EMPTY);
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);

  if (guest) {
    return (
      <section className="card p-6">
        <h3 className="section-title">Password</h3>
        <p className="mt-2 text-sm text-slate-600">
          A guest trial has no password. <Link href="/register" className="font-semibold text-indigo-700 underline">Register</Link> to
          choose one and keep your work.
        </p>
      </section>
    );
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    if (form.next !== form.repeat) {
      setMessage({ text: "The two new passwords are not the same.", error: true });
      return;
    }
    setMessage(null);
    setSaving(true);
    try {
      await api("/api/auth/password", { method: "POST", json: { currentPassword: form.current, newPassword: form.next } });
      setForm(EMPTY);
      setShow(false);
      setMessage({ text: "Password changed. Other devices were signed out.", error: false });
    } catch (err) {
      setMessage({ text: err instanceof Error ? err.message : "The password was not changed.", error: true });
    } finally {
      setSaving(false);
    }
  };

  const field = (key: keyof typeof EMPTY, label: string, autoComplete: string, hint?: string) => (
    <div>
      <label className="label" htmlFor={`pw-${key}`}>
        {label}
      </label>
      <input
        id={`pw-${key}`}
        className="input"
        type={show ? "text" : "password"}
        autoComplete={autoComplete}
        maxLength={256}
        value={form[key]}
        onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
        aria-describedby={hint ? `pw-${key}-hint` : undefined}
        required
      />
      {hint ? (
        <p id={`pw-${key}-hint`} className="mt-1 text-xs text-slate-500">
          {hint}
        </p>
      ) : null}
    </div>
  );

  return (
    <form onSubmit={submit} className="card max-w-xl space-y-4 p-6">
      <div>
        <h3 className="section-title">Change password</h3>
        <p className="muted">You stay signed in here. Every other device is signed out.</p>
      </div>
      {/* Lets a password manager update the right account. */}
      <input type="text" name="username" autoComplete="username" value={email} readOnly hidden />
      {field("current", "Current password", "current-password")}
      {field("next", "New password", "new-password", "At least 8 characters, with a letter and a number.")}
      {field("repeat", "New password again", "new-password")}
      <label className="flex min-h-11 items-center gap-2 text-sm text-slate-700">
        <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> Show passwords
      </label>
      <p role="status" className={`text-sm font-medium ${message?.error ? "text-rose-700" : "text-emerald-700"}`}>
        {message?.text}
      </p>
      <div className="flex justify-end border-t border-slate-100 pt-4">
        <button type="submit" className="btn-primary" disabled={saving}>
          {saving ? <Spinner /> : null} Change password
        </button>
      </div>
    </form>
  );
}
