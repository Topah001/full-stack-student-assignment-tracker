/** Display metadata shared by admin server pages and client components (no server imports). */

export const ACTION_META: Record<string, { label: string; icon: string; tone: string }> = {
  "user.promote": { label: "Granted admin access", icon: "⬆", tone: "bg-violet-50 text-violet-700" },
  "user.demote": { label: "Removed admin access", icon: "⬇", tone: "bg-slate-100 text-slate-700" },
  "user.suspend": { label: "Suspended account", icon: "⛔", tone: "bg-rose-50 text-rose-700" },
  "user.reactivate": { label: "Reactivated account", icon: "✅", tone: "bg-emerald-50 text-emerald-700" },
  "user.signout": { label: "Signed out all sessions", icon: "⏏", tone: "bg-amber-50 text-amber-700" },
  "user.unlock": { label: "Unlocked sign-in", icon: "🔓", tone: "bg-sky-50 text-sky-700" },
  "user.password": { label: "Changed own password", icon: "🔑", tone: "bg-sky-50 text-sky-700" },
  "user.password_reset": { label: "Reset own password by email", icon: "🔑", tone: "bg-amber-50 text-amber-700" },
  "user.delete": { label: "Deleted account", icon: "🗑", tone: "bg-rose-100 text-rose-800" },
  "security.unban": { label: "Lifted IP ban", icon: "🛡", tone: "bg-sky-50 text-sky-700" },
  "security.unlock": { label: "Unlocked sign-in", icon: "🔓", tone: "bg-sky-50 text-sky-700" },
  "security.clear": { label: "Cleared security log", icon: "🧹", tone: "bg-slate-100 text-slate-700" },
  "broadcast.send": { label: "Sent announcement", icon: "📣", tone: "bg-indigo-50 text-indigo-700" },
};

export function actionMeta(action: string) {
  return ACTION_META[action] ?? { label: action, icon: "•", tone: "bg-slate-100 text-slate-700" };
}

export const EVENT_META: Record<string, { label: string; tone: string; description: string }> = {
  rate_limited: { label: "Rate limited", tone: "bg-amber-50 text-amber-700", description: "Too many requests from one IP address" },
  auth_rate_limited: { label: "Sign-in flood", tone: "bg-orange-50 text-orange-700", description: "Too many sign-in attempts from one IP" },
  ip_banned: { label: "IP banned", tone: "bg-rose-100 text-rose-800", description: "IP temporarily banned after repeated violations" },
  banned_request: { label: "Banned IP retried", tone: "bg-rose-50 text-rose-700", description: "Request from an IP that is currently banned" },
  scanner_probe: { label: "Exploit probe", tone: "bg-fuchsia-50 text-fuchsia-700", description: "Scanner looking for PHP, .env, .git, wp-admin…" },
  csrf_blocked: { label: "CSRF blocked", tone: "bg-violet-50 text-violet-700", description: "State-changing call without the anti-forgery header" },
  header_smuggling: { label: "Header smuggling", tone: "bg-rose-100 text-rose-800", description: "Forged internal Next.js header (proxy-bypass attempt)" },
  body_too_large: { label: "Oversized request", tone: "bg-slate-100 text-slate-700", description: "Request body over 1 MB" },
  login_failed: { label: "Failed sign-in", tone: "bg-sky-50 text-sky-700", description: "Wrong email or password" },
  account_locked: { label: "Account locked", tone: "bg-indigo-50 text-indigo-700", description: "5 failed sign-ins, so the account was locked for 15 minutes" },
  suspended_login: { label: "Suspended sign-in", tone: "bg-slate-100 text-slate-700", description: "A suspended account tried to sign in" },
};

export function eventMeta(type: string) {
  return EVENT_META[type] ?? { label: type, tone: "bg-slate-100 text-slate-700", description: "" };
}
