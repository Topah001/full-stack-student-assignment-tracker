"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/client";
import { Spinner, useToast } from "@/components/ui";

/** Starts the 3-day trial for an unregistered visitor, then drops them into the app. */
export function StartGuestTrial({ className = "btn-primary", label = "Start 3-day trial — no sign-up" }: { className?: string; label?: string }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  const start = async () => {
    setBusy(true);
    try {
      const res = await api<{ trialDays: number }>("/api/trial", { method: "POST" });
      toast.push(`Your ${res.trialDays}-day trial is live — everything is unlocked.`, "success");
      router.push("/dashboard");
      router.refresh();
    } catch (err) {
      toast.push(err instanceof Error ? err.message : "Could not start the trial", "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <button onClick={start} disabled={busy} className={className}>
      {busy ? <Spinner /> : null} {busy ? "Starting…" : label}
    </button>
  );
}

/** Gives an expired registered account another 30 free days. */
export function RestartTrial({ className = "btn-primary", label = "Continue free for 30 days" }: { className?: string; label?: string }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  const restart = async () => {
    setBusy(true);
    try {
      await api("/api/trial", { method: "PATCH" });
      toast.push("Done. You have 30 more free days.", "success");
      router.push("/dashboard");
      router.refresh();
    } catch (err) {
      toast.push(err instanceof Error ? err.message : "Could not renew your free days", "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <button onClick={restart} disabled={busy} className={className}>
      {busy ? <Spinner /> : null} {busy ? "Renewing…" : label}
    </button>
  );
}
