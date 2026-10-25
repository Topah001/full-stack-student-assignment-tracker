/**
 * Input validation.
 *
 * SQL injection is prevented structurally: every query goes through Drizzle ORM, which sends
 * values as bound parameters ($1, $2…), never as SQL text. Validation here guards the other
 * risks — wrong types, oversized payloads, malformed ids that would crash Postgres casts, and
 * unsafe redirect targets. We deliberately do NOT strip words like "SELECT" from text: that
 * gives no real protection and would corrupt legitimate notes (e.g. a databases lecture).
 */

export class ValidationError extends Error {
  status = 400;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^\s@<>()[\]\\,;:"]{1,64}@[a-z0-9.-]{1,190}\.[a-z]{2,24}$/i;
// Strip ASCII control characters except tab/newline/carriage return.
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_RE.test(value);
}

export function text(
  value: unknown,
  field: string,
  { min = 0, max = 500, required = false }: { min?: number; max?: number; required?: boolean } = {},
): string {
  if (value === undefined || value === null) {
    if (required) throw new ValidationError(`${field} is required.`);
    return "";
  }
  if (typeof value !== "string" && typeof value !== "number") throw new ValidationError(`${field} must be text.`);
  const cleaned = String(value).replace(CONTROL_CHARS, "").trim();
  if (required && !cleaned) throw new ValidationError(`${field} is required.`);
  if (cleaned.length < min) throw new ValidationError(`${field} must be at least ${min} characters.`);
  if (cleaned.length > max) throw new ValidationError(`${field} must be at most ${max} characters.`);
  return cleaned;
}

export function email(value: unknown): string {
  const cleaned = text(value, "Email", { required: true, max: 254 }).toLowerCase();
  if (!EMAIL_RE.test(cleaned)) throw new ValidationError("Enter a valid email address.");
  return cleaned;
}

export function password(value: unknown, { forSignup = false } = {}): string {
  if (typeof value !== "string" || !value) throw new ValidationError("Password is required.");
  // Upper bound stops hash-flooding (scrypt on multi-MB inputs) as a DoS vector.
  if (value.length > 256) throw new ValidationError("Password is too long.");
  if (forSignup) {
    if (value.length < 8) throw new ValidationError("Password must be at least 8 characters.");
    if (!/[a-z]/i.test(value) || !/\d/.test(value)) {
      throw new ValidationError("Use at least one letter and one number in your password.");
    }
  }
  return value;
}

export function int(value: unknown, field: string, min: number, max: number, fallback?: number): number {
  if ((value === undefined || value === null || value === "") && fallback !== undefined) return fallback;
  const n = Number(value);
  if (!Number.isFinite(n)) throw new ValidationError(`${field} must be a number.`);
  return Math.min(max, Math.max(min, Math.round(n)));
}

export function oneOf<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}

export function optionalDate(value: unknown, field: string): Date | null {
  if (value === undefined || value === null || value === "") return null;
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) throw new ValidationError(`${field} is not a valid date.`);
  const year = date.getUTCFullYear();
  if (year < 2000 || year > 2100) throw new ValidationError(`${field} is out of range.`);
  return date;
}

/** Only allow in-app relative links — blocks javascript: URLs and open redirects ("//evil.com"). */
export function safeHref(value: unknown, fallback = "/dashboard"): string {
  if (typeof value !== "string") return fallback;
  const href = value.trim();
  if (!href.startsWith("/") || href.startsWith("//") || href.startsWith("/\\")) return fallback;
  if (/[\u0000-\u001F]/.test(href)) return fallback;
  return href.slice(0, 300);
}
