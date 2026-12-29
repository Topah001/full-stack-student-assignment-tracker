import { Suspense } from "react";
import { redirect } from "next/navigation";
import { ensureSeeded } from "@/db/seed";
import { getSessionUser } from "@/lib/auth";
import { AuthForm } from "@/components/auth-form";
import { mailReady } from "@/lib/mailer";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  await ensureSeeded();
  const user = await getSessionUser();
  // Guests may continue: they can switch to an account they already have.
  if (user && user.trialKind !== "guest") redirect("/dashboard");

  return (
    <div className="flex min-h-screen items-center justify-center px-5 py-12">
      <div className="grid w-full max-w-5xl items-center gap-12 lg:grid-cols-2">
        <Suspense fallback={<div className="skeleton h-96 w-full max-w-md rounded-2xl" />}>
          <AuthForm mode="login" canReset={mailReady} />
        </Suspense>
        <div className="hidden lg:block">
          <div className="card relative overflow-hidden p-7">
            <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-indigo-300/30 blur-2xl" />
            <p className="text-xs font-semibold uppercase tracking-wide text-indigo-600">Inside the demo</p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">A term&apos;s worth of work, already tracked</h2>
            <ul className="mt-5 space-y-3 text-sm text-slate-600">
              {[
                "5 modules with colour-coded workloads",
                "12 assignments across every status",
                "4 note sets summarised with key points & concepts",
                "Generated practice tests with graded attempts",
                "A live notification feed of deadline nudges",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-[10px] font-bold text-emerald-700">
                    ✓
                  </span>
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
