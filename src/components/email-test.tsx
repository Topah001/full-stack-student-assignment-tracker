"use client";

import { useState } from "react";
import { api } from "@/lib/client";
import { Spinner } from "@/components/ui";

export function EmailTest({ ready, to, resetTo, site }: { ready: boolean; to: string; resetTo: string; site: string }) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ text: string; error: boolean } | null>(null);

  const send = async () => {
    setBusy(true);
    setResult(null);
    try {
      await api("/api/admin/email-test", { method: "POST" });
      setResult({ text: `Sent. Check ${to}, and the spam folder too.`, error: false });
    } catch (err) {
      setResult({ text: err instanceof Error ? err.message : "The test was not sent.", error: true });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card max-w-xl space-y-3 p-6">
      <h3 className="section-title">Forgotten-password emails</h3>
      {ready ? (
        <>
          <p className="text-sm text-slate-600">
            On. If you forget your own password, the link goes to <span className="font-semibold">{resetTo}</span> and opens{" "}
            <span className="break-words font-semibold">{site}</span>. If the site moves, set APP_URL to the new address.
          </p>
          <button type="button" className="btn-secondary" onClick={send} disabled={busy}>
            {busy ? <Spinner /> : null} Send me a test email
          </button>
          <p role="status" className={`text-sm font-medium ${result?.error ? "text-rose-700" : "text-emerald-700"}`}>
            {result?.text}
          </p>
        </>
      ) : (
        <p className="text-sm text-slate-600">
          Off. To turn them on, add two settings where the site is hosted: SMTP_USER (your Gmail address) and SMTP_PASS (a Gmail app
          password). Until then, keep your password somewhere safe.
        </p>
      )}
    </section>
  );
}
