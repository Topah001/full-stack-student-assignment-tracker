/**
 * Caps on outgoing email, so nobody can flood an inbox or use up the mailbox's daily allowance.
 * In memory, like the sign-in lockouts: a restart clears it.
 */
type Window = { count: number; resetAt: number };
const windows = new Map<string, Window>();
const HOUR = 3_600_000;

function take(key: string, limit: number, ms: number, now: number): boolean {
  const current = windows.get(key);
  if (!current || current.resetAt <= now) {
    windows.set(key, { count: 1, resetAt: now + ms });
    return true;
  }
  if (current.count >= limit) return false;
  current.count += 1;
  return true;
}

/**
 * 3 an hour and 6 a day for each account. Students also share 100 a day, which protects the mailbox;
 * admins don't, so using that up can never stop the owner from getting back in.
 */
export function mayMail(account: string, { admin = false, now = Date.now() } = {}): boolean {
  if (windows.size > 5_000) for (const [key, w] of windows) if (w.resetAt <= now) windows.delete(key);
  return (
    take(`hour:${account}`, 3, HOUR, now) &&
    take(`day:${account}`, 6, 24 * HOUR, now) &&
    (admin || take("students", 100, 24 * HOUR, now))
  );
}

/** 20 reset requests an hour from one address, counted whether or not the account exists. */
export function mayAsk(ip: string, now = Date.now()): boolean {
  return take(`ip:${ip}`, 20, HOUR, now);
}
