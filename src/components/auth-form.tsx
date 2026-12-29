"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/client";
import { Spinner, useToast } from "@/components/ui";
import { DEMO_SIGN_IN } from "@/lib/demo-credentials";
import { GUEST_TRIAL_DAYS, REGISTERED_TRIAL_DAYS } from "@/lib/trial";
import { StartGuestTrial } from "@/components/trial-actions";



export function AuthForm({ mode, canReset = false }: { mode: "login" | "register"; canReset?: boolean }) {
  const router = useRouter();
  const params = useSearchParams();
  const toast = useToast();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: "",
    email: params.get("demo") ? DEMO_SIGN_IN.avery.email : "",
    password: params.get("demo") ? DEMO_SIGN_IN.avery.password : "",
    institution: "",
    program: "",
  });

  const set = (key: keyof typeof form) => (event: React.ChangeEvent<HTMLInputElement>) =>
    setForm((prev) => ({ ...prev, [key]: event.target.value }));

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    void run(form);
  };

  const run = async (values: typeof form) => {
    setLoading(true);
    setError(null);
    try {
      const tzOffset = new Date().getTimezoneOffset();
      let destination = "/dashboard";
      if (mode === "login") {
        const result = await api<{ role?: string; inbox?: { analysed: number; remindersCreated: number } }>("/api/auth/login", {
          method: "POST",
          json: { email: values.email, password: values.password, tzOffset },
        });
        if (result.role === "admin") destination = "/admin";
        const analysed = result.inbox?.analysed ?? 0;
        toast.push(
          analysed ? `Welcome back! ${analysed} sample email(s) from the demo inbox analysed.` : "Welcome back!",
          "success",
        );
      } else {
        await api("/api/auth/register", { method: "POST", json: { ...values, tzOffset } });
        toast.push("Workspace created — let's get you organised.", "success");
      }
      router.push(destination);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-md">
      <Link href="/" className="mb-8 inline-flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-cyan-400 text-sm font-black text-white shadow-lg">
          SF
        </span>
        <span className="text-sm font-bold tracking-tight text-slate-900">StudyForge</span>
      </Link>

      <h1 className="text-3xl font-black tracking-tight text-slate-900">
        {mode === "login" ? "Welcome back" : "Create your workspace"}
      </h1>
      <p className="mt-2 text-sm text-slate-600">
        {mode === "login"
          ? "Sign in to pick up where you left off."
          : `Two minutes of setup, then a ${REGISTERED_TRIAL_DAYS}-day free trial with every feature unlocked — no card needed.`}
      </p>

      <form onSubmit={submit} className="mt-7 space-y-4">
        {mode === "register" ? (
          <div>
            <label className="label" htmlFor="name">
              Full name
            </label>
            <input id="name" className="input" value={form.name} onChange={set("name")} placeholder="Jordan Okafor" required />
          </div>
        ) : null}

        <div>
          <label className="label" htmlFor="email">
            University email
          </label>
          <input
            id="email"
            type="email"
            className="input"
            value={form.email}
            onChange={set("email")}
            placeholder="you@university.edu"
            required
          />
        </div>

        <div>
          <label className="label" htmlFor="password">
            Password
          </label>
          <input
            id="password"
            type="password"
            className="input"
            value={form.password}
            onChange={set("password")}
            placeholder={mode === "register" ? "At least 8 characters" : "••••••••"}
            required
          />
          {mode === "login" && canReset ? (
            <p className="mt-2 text-right text-sm">
              <Link href="/forgot" className="font-semibold text-indigo-600 hover:underline">
                Forgot password?
              </Link>
            </p>
          ) : null}
        </div>

        {mode === "register" ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="institution">
                Institution
              </label>
              <input id="institution" className="input" value={form.institution} onChange={set("institution")} placeholder="Northgate University" />
            </div>
            <div>
              <label className="label" htmlFor="program">
                Programme
              </label>
              <input id="program" className="input" value={form.program} onChange={set("program")} placeholder="BSc Computer Science" />
            </div>
          </div>
        ) : null}

        {error ? (
          <p className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700">{error}</p>
        ) : null}

        <button type="submit" className="btn-primary w-full py-3" disabled={loading}>
          {loading ? <Spinner /> : null}
          {mode === "login" ? "Sign in" : "Create account"}
        </button>
      </form>

      {mode === "login" ? (
        <div className="mt-4 rounded-2xl border border-dashed border-emerald-200 bg-emerald-50/60 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">Not ready to commit?</p>
          <p className="mt-1 text-sm text-slate-600">
            Skip sign-up and use everything for {GUEST_TRIAL_DAYS} days. Register later and this workspace carries over with a{" "}
            {REGISTERED_TRIAL_DAYS}-day trial.
          </p>
          <div className="mt-3">
            <StartGuestTrial className="btn-secondary btn-sm" label={`Start ${GUEST_TRIAL_DAYS}-day trial — no sign-up`} />
          </div>
        </div>
      ) : null}

      <p className="mt-6 text-sm text-slate-600">
        {mode === "login" ? (
          <>
            New here?{" "}
            <Link href="/register" className="font-semibold text-indigo-600 hover:underline">
              Create an account
            </Link>
          </>
        ) : (
          <>
            Already have an account?{" "}
            <Link href="/login" className="font-semibold text-indigo-600 hover:underline">
              Sign in
            </Link>
          </>
        )}
      </p>
    </div>
  );
}
