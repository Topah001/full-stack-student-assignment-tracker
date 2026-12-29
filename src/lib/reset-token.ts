import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { isUuid } from "@/lib/validation";

export const RESET_MINUTES = 30;

type Account = { id: string; email: string; passwordHash: string };

/**
 * A reset link carries "<user id>.<expiry>.<signature>". The signature is keyed by the current
 * password hash plus a server secret, so a link stops working once the password changes, and
 * neither a copy of the database nor the secret alone is enough to forge one.
 */
function sign(user: Account, expires: number, secret: string): Buffer {
  const key = createHash("sha256").update(`${user.passwordHash}\n${secret}`).digest();
  return createHmac("sha256", key).update(`reset\n${user.id}\n${user.email}\n${expires}`).digest();
}

export function createResetToken(user: Account, secret: string, now = Date.now()): string {
  if (!secret) throw new Error("A server secret is required to create a reset link");
  const expires = now + RESET_MINUTES * 60_000;
  return `${user.id}.${expires}.${sign(user, expires, secret).toString("base64url")}`;
}

/** Reads the account id out of a link. This proves nothing: call checkResetToken before trusting it. */
export function resetTokenUserId(token: unknown): string | null {
  if (typeof token !== "string" || token.length > 200) return null;
  const parts = token.split(".");
  return parts.length === 3 && isUuid(parts[0]) ? parts[0] : null;
}

export function checkResetToken(token: string, user: Account, secret: string, now = Date.now()): boolean {
  if (!secret || resetTokenUserId(token) !== user.id) return false;
  const [, rawExpires, signature] = token.split(".");
  if (!/^\d{13}$/.test(rawExpires) || Number(rawExpires) <= now) return false;
  const given = Buffer.from(signature, "base64url");
  const expected = sign(user, Number(rawExpires), secret);
  return given.length === expected.length && timingSafeEqual(given, expected);
}
