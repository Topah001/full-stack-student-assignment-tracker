"use client";

import Link from "next/link";
import { useState } from "react";
import { api } from "@/lib/client";
import { Spinner } from "@/components/ui";

export function ResetForm() {
  const [next, setNext] = useState("");
  const [repeat, setRepeat] = useState("");
  const [show, setShow] = useState(false);
  const [state, setState] = useState<"idle" | "saving" | "done">("idle");
  const [error, setError] = useState("");
  const [badLink, setBadLink] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    setBadLink(false);
    if (next !== repeat) return setError("The two passwords are not the same.");
    const token = window.location.hash.slice(1);
    if (!token) {
      setBadLink(true);
      return setError("This page needs the link from your email. Open that link again, or ask for a new one.");
    }
    setState("saving");
    try {
      await api("/api/auth/reset", { method: "POST", json: { token, password: next } });
      // Take the used link out of the address bar.
      window.history.replaceState(null, "", "/reset");
      setNext("");
      setRepeat("");
      setState("done");
    } catch (err) {
      const text = err instanceof Error ? err.message : "The password was not changed.";
      setBadLink(text.startsWith("This link"));
      setError(text);
      setState("idle");
    }
  };

  if (state === "done") {
    return (
      <div role="status" className="mt-7 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
        <p className="font-semibold">Password changed</p>
        <p className="mt-1">You were signed out on every device. Sign in with your new password.</p>
        <Link href="/login" className="btn-primary mt-4 inline-flex">
          Sign in
        </Link>
      </div>
    );
  }

  const type = show ? "text" : "password";
  return (
    <form onSubmit={submit} className="mt-7 space-y-4">
      <div>
        <label className="label" htmlFor="next">
          New password
        </label>
        <input id="next" type={type} autoComplete="new-password" maxLength={256} className="input" value={next} onChange={(e) => setNext(e.target.value)} aria-describedby="next-hint" required />
        <p id="next-hint" className="mt-1 text-xs text-slate-500">
          At least 8 characters, with a letter and a number.
        </p>
      </div>
      <div>
        <label className="label" htmlFor="repeat">
          New password again
        </label>
        <input id="repeat" type={type} autoComplete="new-password" maxLength={256} className="input" value={repeat} onChange={(e) => setRepeat(e.target.value)} required />
      </div>
      <label className="flex min-h-11 items-center gap-2 text-sm text-slate-700">
        <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> Show passwords
      </label>
      {error ? (
        <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700">
          {error}{" "}
          {badLink ? (
            <Link href="/forgot" className="underline">
              Get a new link
            </Link>
          ) : null}
        </p>
      ) : null}
      <button type="submit" className="btn-primary w-full py-3" disabled={state === "saving"}>
        {state === "saving" ? <Spinner /> : null} Save new password
      </button>
    </form>
  );
}
