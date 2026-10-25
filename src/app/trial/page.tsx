import Link from "next/link";
import type { Metadata } from "next";
import { getSessionUser } from "@/lib/auth";
import { trialEndLabel, trialStatus, REGISTERED_TRIAL_DAYS, GUEST_TRIAL_DAYS } from "@/lib/trial";
import { StartGuestTrial, RestartTrial } from "@/components/trial-actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Free trial · StudyForge" };

const PERKS = [
  ["Assignments", "Deadlines, progress sliders, priorities and milestone notifications."],
  ["Note intelligence", "Summaries, key points, concept charts and matched YouTube lessons."],
  ["Practice tests", "Generated from your own notes and graded with explanations."],
  ["Inbox reminders", "Emails analysed for events, lectures and deadlines, with reminders."],
  ["Admin portal", "Admins also get user management, a security monitor and announcements."],
] as const;

const PLANS = [
  {
    name: "Guest",
    price: "Free",
    detail: `${GUEST_TRIAL_DAYS}-day trial, no sign-up`,
    highlight: false,
    features: ["Full app for 3 days", "Temporary workspace", "Register later to keep it", "No card required"],
  },
  {
    name: "Student",
    price: `Free for ${REGISTERED_TRIAL_DAYS} days`,
    detail: "then continue on campus licensing",
    highlight: true,
    features: [
      `${REGISTERED_TRIAL_DAYS}-day free trial`,
      "Keeps your guest workspace when you upgrade",
      "Every feature, no limits",
      "Cancel nothing — no card taken",
    ],
  },
  {
    name: "Campus",
    price: "Institution",
    detail: "departments & cohorts",
    highlight: false,
    features: ["Bulk enrolment", "Cohort reporting", "SSO integration", "Priority support"],
  },
] as const;

export default async function TrialPage() {
  const user = await getSessionUser();
  const trial = user ? trialStatus(user) : null;
  const isGuest = trial?.kind === "guest";
  const expired = Boolean(trial?.expired);

  return (
    <div className="relative min-h-screen overflow-hidden">
      <div className="pointer-events-none absolute -left-32 -top-32 h-[420px] w-[420px] rounded-full bg-emerald-400/25 blur-3xl" />
      <div className="pointer-events-none absolute -right-24 top-40 h-[360px] w-[360px] rounded-full bg-indigo-400/25 blur-3xl" />

      <header className="relative mx-auto flex max-w-5xl items-center justify-between px-5 py-6">
        <Link href="/" className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-cyan-400 text-sm font-black text-white shadow-lg">
            SF
          </span>
          <span className="text-sm font-bold tracking-tight text-slate-900">StudyForge</span>
        </Link>
        <nav className="flex items-center gap-2">
          {user ? (
            <Link href="/dashboard" className="btn-secondary">
              Back to app
            </Link>
          ) : (
            <>
              <Link href="/login" className="btn-ghost">
                Sign in
              </Link>
              <Link href="/register" className="btn-primary">
                Register free
              </Link>
            </>
          )}
        </nav>
      </header>

      <main className="relative mx-auto max-w-5xl px-5 pb-16">
        {user && trial ? (
          /* --------------------------- signed-in state --------------------------- */
          <>
            {expired ? (
              <section className="card animate-fade-up mt-6 border-rose-200 bg-rose-50/60 p-8 text-center">
                <span className="text-4xl">⏳</span>
                <h1 className="mt-3 text-3xl font-black tracking-tight text-slate-900">
                  {isGuest ? "Your 3-day guest trial has ended" : "Your 30-day free trial has ended"}
                </h1>
                <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-slate-600">
                  {isGuest
                    ? "Good news: nothing you made was deleted. Register free and your workspace keeps everything, with a fresh 30-day trial."
                    : "Your workspace is still here and read-only until access is restored. This preview doesn't process payments, so you can restart the demo trial at any time."}
                </p>
                <div className="mt-6 flex flex-wrap justify-center gap-3">
                  {isGuest ? (
                    <>
                      <Link href="/register" className="btn-primary px-5 py-3">
                        Register & keep my workspace · 30 days free
                      </Link>
                      <Link href="/login" className="btn-secondary px-5 py-3">
                        Use an existing account
                      </Link>
                    </>
                  ) : (
                    <>
                      <RestartTrial />
                      <Link href="/" className="btn-secondary">
                        See plans
                      </Link>
                    </>
                  )}
                </div>
              </section>
            ) : (
              <section className="card animate-fade-up mt-6 overflow-hidden p-8">
                <div className="flex flex-wrap items-start justify-between gap-6">
                  <div>
                    <span className={`badge ${isGuest ? "bg-amber-50 text-amber-700" : "bg-emerald-50 text-emerald-700"}`}>
                      {isGuest ? "Guest trial" : "Free trial"}
                    </span>
                    <h1 className="mt-3 text-3xl font-black tracking-tight text-slate-900">
                      {trial.daysLeft} day{trial.daysLeft === 1 ? "" : "s"} left on your trial
                    </h1>
                    <p className="mt-2 text-sm text-slate-600">
                      {isGuest
                        ? `Your trial runs until ${trialEndLabel(trial)} on an unregistered workspace. Register before it ends and this becomes a ${REGISTERED_TRIAL_DAYS}-day trial with everything kept.`
                        : `Everything is unlocked until ${trialEndLabel(trial)}. No card was taken and there's nothing to cancel.`}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-4xl font-black tracking-tight text-slate-900">{trial.percentLeft}%</p>
                    <p className="text-[11px] uppercase tracking-wide text-slate-400">remaining</p>
                  </div>
                </div>

                <div className="mt-5 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full ${trial.soon ? "bg-gradient-to-r from-amber-400 to-orange-500" : "bg-gradient-to-r from-emerald-400 to-teal-500"}`}
                    style={{ width: `${Math.max(2, trial.percentLeft)}%` }}
                  />
                </div>
                <div className="mt-2 flex flex-wrap justify-between gap-2 text-xs text-slate-500">
                  <span>{trial.soon ? `⚠️ Less than ${Math.max(1, trial.daysLeft)} day(s) left` : `Ends ${trialEndLabel(trial)}`}</span>
                  <span>{trial.hoursLeft} hours · {trial.minutesLeft} minutes</span>
                </div>

                <div className="mt-6 flex flex-wrap gap-3 border-t border-slate-100 pt-5">
                  {isGuest ? (
                    <Link href="/register" className="btn-primary">
                      Register to get {REGISTERED_TRIAL_DAYS} days & keep this workspace
                    </Link>
                  ) : (
                    <Link href="/dashboard" className="btn-primary">
                      Back to the app
                    </Link>
                  )}
                  <Link href="/dashboard/settings" className="btn-secondary">
                    Account settings
                  </Link>
                </div>
              </section>
            )}
          </>
        ) : (
          /* --------------------------- visitor state --------------------------- */
          <section className="animate-fade-up mt-6 text-center">
            <span className="badge bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100">Free trial · no card required</span>
            <h1 className="mt-5 text-4xl font-black leading-tight tracking-tight text-slate-900 sm:text-6xl">
              {REGISTERED_TRIAL_DAYS} days free.
              <span className="block bg-gradient-to-r from-indigo-600 to-cyan-500 bg-clip-text text-transparent">
                Or {GUEST_TRIAL_DAYS} days without signing up.
              </span>
            </h1>
            <p className="mx-auto mt-4 max-w-2xl text-base text-slate-600">
              Register and you get a full {REGISTERED_TRIAL_DAYS}-day trial from the first sign-in. Not ready to register? Start a{" "}
              {GUEST_TRIAL_DAYS}-day guest trial in one click — if you register later, your workspace comes with you and the clock resets to{" "}
              {REGISTERED_TRIAL_DAYS} days.
            </p>
            <div className="mt-7 flex flex-wrap justify-center gap-3">
              <Link href="/register" className="btn-primary px-5 py-3 text-base">
                Create an account · {REGISTERED_TRIAL_DAYS} days free
              </Link>
              <StartGuestTrial className="btn-secondary px-5 py-3 text-base" label={`Start ${GUEST_TRIAL_DAYS}-day trial — no sign-up`} />
            </div>
          </section>
        )}

        {/* ------------------------------ plans ------------------------------ */}
        <div className="mt-12 grid gap-4 lg:grid-cols-3">
          {PLANS.map((plan) => (
            <div
              key={plan.name}
              className={`card p-6 transition ${plan.highlight ? "ring-2 ring-indigo-400" : ""}`}
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-slate-900">{plan.name}</h3>
                {plan.highlight ? <span className="badge bg-indigo-50 text-indigo-700">You start here</span> : null}
              </div>
              <p className="mt-3 text-2xl font-black tracking-tight text-slate-900">{plan.price}</p>
              <p className="text-xs text-slate-500">{plan.detail}</p>
              <ul className="mt-4 space-y-2">
                {plan.features.map((feature) => (
                  <li key={feature} className="flex gap-2 text-sm text-slate-600">
                    <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-[9px] font-bold text-emerald-700">
                      ✓
                    </span>
                    {feature}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-10 grid gap-4 sm:grid-cols-2">
          {PERKS.map(([title, blurb]) => (
            <div key={title} className="card-tight p-4">
              <p className="text-sm font-semibold text-slate-900">{title}</p>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">{blurb}</p>
            </div>
          ))}
        </div>

        <p className="mt-8 text-center text-xs text-slate-500">
          Demo billing: this preview doesn't take payments. Admin accounts are exempt from trials, and expired accounts can
          restart their demo trial from the banner above.
        </p>
      </main>
    </div>
  );
}
