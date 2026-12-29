"use client";

import { useState } from "react";
import { api } from "@/lib/client";
import { Spinner } from "@/components/ui";

export function ForgotForm() {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState("");

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setState("sending");
    setError("");
    try {
      await api("/api/auth/forgot", { method: "POST", json: { email } });
      setState("sent");
    } catch (err) {
      setError(err instanceof Error ? err.message : "The request was not sent.");
      setState("idle");
    }
  };

  if (state === "sent") {
    return (
      <div role="status" className="mt-7 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
        <p className="font-semibold">Check your email</p>
        <p className="mt-1">
          If {email} has an account, a reset link is on its way. It can take a few minutes. Look in your spam folder too.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="mt-7 space-y-4">
      <div>
        <label className="label" htmlFor="email">
          Email you sign in with
        </label>
        <input id="email" type="email" autoComplete="username" className="input" value={email} onChange={(e) => setEmail(e.target.value)} required />
      </div>
      {error ? (
        <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700">
          {error}
        </p>
      ) : null}
      <button type="submit" className="btn-primary w-full py-3" disabled={state === "sending"}>
        {state === "sending" ? <Spinner /> : null} Send reset link
      </button>
    </form>
  );
}
