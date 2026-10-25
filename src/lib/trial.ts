/**
 * Free-trial rules for StudyForge.
 *
 *   • Registered accounts  → 30-day free trial, starting the moment they sign up.
 *   • Unregistered guests  → 3-day free trial, no sign-up needed (a temporary workspace is
 *     created and upgraded in place when they later register, keeping their data).
 *
 * Admin accounts are exempt. Accounts created before trials existed (trialEndsAt = null)
 * are treated as active rather than retroactively locked out.
 */

export const REGISTERED_TRIAL_DAYS = 30;
export const GUEST_TRIAL_DAYS = 3;

export type TrialKind = "registered" | "guest" | "none";

export type TrialInfo = {
  kind: TrialKind;
  exempt: boolean;
  endsAt: Date | null;
  /** false when no expiry is set at all */
  bounded: boolean;
  active: boolean;
  expired: boolean;
  daysLeft: number;
  hoursLeft: number;
  minutesLeft: number;
  totalDays: number;
  /** 0–100 of the trial window remaining, for a countdown bar */
  percentLeft: number;
  soon: boolean;
};

const DAY_MS = 86_400_000;

export function trialStatus(user: {
  role: string;
  trialKind: string;
  trialEndsAt: Date | string | null;
}): TrialInfo {
  const kind: TrialKind = user.trialKind === "guest" ? "guest" : "registered";
  const endsAt = user.trialEndsAt ? new Date(user.trialEndsAt) : null;
  const now = Date.now();

  if (user.role === "admin" || !endsAt) {
    return {
      kind: user.role === "admin" ? "none" : kind,
      exempt: true,
      endsAt,
      bounded: Boolean(endsAt),
      active: true,
      expired: false,
      daysLeft: 0,
      hoursLeft: 0,
      minutesLeft: 0,
      totalDays: kind === "guest" ? GUEST_TRIAL_DAYS : REGISTERED_TRIAL_DAYS,
      percentLeft: 100,
      soon: false,
    };
  }

  const left = endsAt.getTime() - now;
  const expired = left <= 0;
  const totalDays = kind === "guest" ? GUEST_TRIAL_DAYS : REGISTERED_TRIAL_DAYS;
  const minutesLeft = Math.max(0, Math.ceil(left / 60_000));
  const daysLeft = Math.max(0, Math.ceil(left / DAY_MS));

  return {
    kind,
    exempt: false,
    endsAt,
    bounded: true,
    active: !expired,
    expired,
    daysLeft,
    hoursLeft: Math.max(0, Math.ceil(left / 3_600_000)),
    minutesLeft,
    totalDays,
    percentLeft: Math.max(0, Math.min(100, Math.round((left / (totalDays * DAY_MS)) * 100))),
    soon: !expired && left <= 3 * DAY_MS,
  };
}

/** Human sentence for a trial's end, e.g. "ends 21 Nov 2026". */
export function trialEndLabel(trial: TrialInfo, locale = "en-US"): string {
  if (!trial.endsAt) return "No expiry";
  return trial.endsAt.toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" });
}

export function trialChipText(trial: TrialInfo): string {
  if (trial.expired) return "Trial ended";
  if (!trial.bounded) return "";
  if (trial.kind === "guest") {
    return trial.hoursLeft <= 48 && trial.hoursLeft > 0
      ? `Guest trial · ${trial.hoursLeft}h left`
      : `Guest trial · ${trial.daysLeft}d left`;
  }
  return `Trial · ${trial.daysLeft}d left`;
}
