/**
 * Process-wide security state, shared by the edge proxy (src/proxy.ts) and the route handlers.
 *
 * It lives on globalThis so every server bundle in the process sees the same instance, which lets
 * the admin portal read events and lift bans that the proxy enforces. It is in-memory on purpose:
 * a flood of blocked requests must never turn into a flood of database writes. Run more than one
 * server instance and this moves to Redis (same functions, shared store).
 */

export type SecurityEventType =
  | "rate_limited"
  | "auth_rate_limited"
  | "ip_banned"
  | "banned_request"
  | "scanner_probe"
  | "csrf_blocked"
  | "header_smuggling"
  | "body_too_large"
  | "login_failed"
  | "account_locked"
  | "suspended_login";

export type SecurityEvent = {
  id: number;
  at: number;
  lastAt: number;
  count: number;
  type: SecurityEventType;
  ip: string;
  path: string;
  detail: string;
};

type Offender = { strikes: number; firstStrikeAt: number; bannedUntil: number };
type Failure = { count: number; lockedUntil: number; last: number; ip: string };

type Store = {
  seq: number;
  startedAt: number;
  events: SecurityEvent[];
  totals: Partial<Record<SecurityEventType, number>>;
  offenders: Map<string, Offender>;
  failures: Map<string, Failure>;
};

const MINUTE = 60_000;
const MAX_EVENTS = 400;
const COALESCE_MS = 15_000;
const STRIKES_BEFORE_BAN = 20;
const STRIKE_WINDOW_MS = 10 * MINUTE;
export const BAN_MS = 15 * MINUTE;
const MAX_LOGIN_FAILURES = 5;
const LOCK_MS = 15 * MINUTE;
const TRUSTED_PROXY_HOPS = Math.max(1, Number(process.env.TRUSTED_PROXY_HOPS ?? 1));

const KEY = Symbol.for("studyforge.security");

function store(): Store {
  const g = globalThis as unknown as Record<symbol, Store | undefined>;
  if (!g[KEY]) {
    g[KEY] = { seq: 0, startedAt: Date.now(), events: [], totals: {}, offenders: new Map(), failures: new Map() };
  }
  return g[KEY]!;
}

export function clientIpFromHeaders(headers: Headers): string {
  const xff = headers.get("x-forwarded-for");
  if (xff) {
    // Rightmost entries are appended by our own proxies and can't be forged by the client.
    const parts = xff.split(",").map((p) => p.trim()).filter(Boolean);
    const candidate = parts[Math.max(0, parts.length - TRUSTED_PROXY_HOPS)];
    if (candidate) return candidate.slice(0, 64);
  }
  return headers.get("x-real-ip")?.trim().slice(0, 64) || "local";
}

/* ------------------------------- Event log ------------------------------- */

export function recordSecurityEvent(type: SecurityEventType, ip: string, path = "", detail = ""): void {
  const s = store();
  const now = Date.now();
  s.totals[type] = (s.totals[type] ?? 0) + 1;

  // Repeats from the same source fold into one row, so a single flooder can't flush the log.
  const match = s.events.slice(0, 30).find((e) => e.type === type && e.ip === ip && now - e.lastAt < COALESCE_MS);
  if (match) {
    match.count += 1;
    match.lastAt = now;
    if (path) match.path = path.slice(0, 200);
    return;
  }

  s.seq += 1;
  s.events.unshift({ id: s.seq, at: now, lastAt: now, count: 1, type, ip, path: path.slice(0, 200), detail: detail.slice(0, 300) });
  if (s.events.length > MAX_EVENTS) s.events.length = MAX_EVENTS;
}

export function clearSecurityEvents(): number {
  const s = store();
  const n = s.events.length;
  s.events = [];
  return n;
}

/* ---------------------------- Strikes & bans ----------------------------- */

function pruneOffenders(now: number) {
  const s = store();
  if (s.offenders.size < 5_000) return;
  for (const [ip, o] of s.offenders) {
    if (o.bannedUntil < now && now - o.firstStrikeAt > STRIKE_WINDOW_MS) s.offenders.delete(ip);
  }
}

export function strike(ip: string, weight = 1, path = ""): void {
  const s = store();
  const now = Date.now();
  let record = s.offenders.get(ip);
  if (!record || (record.bannedUntil < now && now - record.firstStrikeAt > STRIKE_WINDOW_MS)) {
    record = { strikes: 0, firstStrikeAt: now, bannedUntil: 0 };
    s.offenders.set(ip, record);
  }
  if (record.bannedUntil > now) return;
  record.strikes += weight;
  if (record.strikes >= STRIKES_BEFORE_BAN) {
    record.bannedUntil = now + BAN_MS;
    recordSecurityEvent("ip_banned", ip, path, `Banned for ${BAN_MS / MINUTE} min after repeated violations`);
  }
  pruneOffenders(now);
}

export function banSecondsLeft(ip: string): number {
  const record = store().offenders.get(ip);
  if (!record) return 0;
  const left = record.bannedUntil - Date.now();
  return left > 0 ? Math.ceil(left / 1000) : 0;
}

export function unbanIp(ip: string): boolean {
  return store().offenders.delete(ip);
}

export function listBans() {
  const now = Date.now();
  return [...store().offenders.entries()]
    .filter(([, o]) => o.bannedUntil > now)
    .map(([ip, o]) => ({ ip, bannedUntil: o.bannedUntil, strikes: o.strikes }))
    .sort((a, b) => b.bannedUntil - a.bannedUntil);
}

/* ---------------------------- Account lockout ---------------------------- */
/* Stops password guessing against one account even when the attacker        */
/* rotates IP addresses (complements the per-IP limits in the proxy).        */

export function lockoutMinutesLeft(email: string): number {
  const entry = store().failures.get(email);
  if (!entry) return 0;
  const left = entry.lockedUntil - Date.now();
  return left > 0 ? Math.ceil(left / MINUTE) : 0;
}

/** Returns true when this failure locked the account. */
export function recordLoginFailure(email: string, ip: string): boolean {
  const s = store();
  const now = Date.now();
  recordSecurityEvent("login_failed", ip, "/api/auth/login", email);
  const entry = s.failures.get(email);
  if (!entry || now - entry.last > LOCK_MS) {
    s.failures.set(email, { count: 1, lockedUntil: 0, last: now, ip });
    return false;
  }
  entry.count += 1;
  entry.last = now;
  entry.ip = ip;
  if (entry.count >= MAX_LOGIN_FAILURES && entry.lockedUntil < now) {
    entry.lockedUntil = now + LOCK_MS;
    recordSecurityEvent("account_locked", ip, "/api/auth/login", `${email} locked for ${LOCK_MS / MINUTE} min`);
    return true;
  }
  if (s.failures.size > 10_000) for (const [k, v] of s.failures) if (now - v.last > LOCK_MS) s.failures.delete(k);
  return false;
}

export function clearLoginFailures(email: string): void {
  store().failures.delete(email);
}

export function unlockAccount(email: string): boolean {
  return store().failures.delete(email);
}

export function listLockouts() {
  const now = Date.now();
  return [...store().failures.entries()]
    .filter(([, f]) => f.lockedUntil > now)
    .map(([email, f]) => ({ email, count: f.count, lockedUntil: f.lockedUntil, ip: f.ip }));
}

/* -------------------------------- Snapshot ------------------------------- */

export type SecuritySnapshot = {
  startedAt: number;
  now: number;
  events: SecurityEvent[];
  totals: Partial<Record<SecurityEventType, number>>;
  last24h: Partial<Record<SecurityEventType, number>>;
  bans: { ip: string; bannedUntil: number; strikes: number }[];
  lockouts: { email: string; count: number; lockedUntil: number; ip: string }[];
  trackedIps: number;
};

export function securitySnapshot(limit = 200): SecuritySnapshot {
  const s = store();
  const now = Date.now();
  const dayAgo = now - 24 * 60 * MINUTE;
  const last24h: Partial<Record<SecurityEventType, number>> = {};
  for (const e of s.events) if (e.lastAt >= dayAgo) last24h[e.type] = (last24h[e.type] ?? 0) + e.count;
  return {
    startedAt: s.startedAt,
    now,
    events: s.events.slice(0, limit),
    totals: { ...s.totals },
    last24h,
    bans: listBans(),
    lockouts: listLockouts(),
    trackedIps: s.offenders.size,
  };
}
