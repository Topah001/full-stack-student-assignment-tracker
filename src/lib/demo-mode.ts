/**
 * Demo mode switches on the public demo accounts and their sample data.
 *
 * An explicit DEMO_MODE=true or DEMO_MODE=false always wins. Without it, demo mode is on for local
 * development and off in production, so a live site never seeds accounts with published passwords.
 */
export function isDemoMode(env: { DEMO_MODE?: string; NODE_ENV?: string } = process.env): boolean {
  const flag = env.DEMO_MODE?.trim().toLowerCase();
  if (flag === "true" || flag === "1") return true;
  if (flag === "false" || flag === "0") return false;
  return env.NODE_ENV !== "production";
}
