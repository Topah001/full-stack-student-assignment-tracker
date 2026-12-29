import { password, ValidationError } from "@/lib/validation";

/** Checks a change-password request. The new password follows the same rules as registering. */
export function newPassword(body: Record<string, unknown>): { current: string; next: string } {
  if (typeof body.currentPassword !== "string" || !body.currentPassword) {
    throw new ValidationError("Enter your current password.");
  }
  if (typeof body.newPassword !== "string" || !body.newPassword) throw new ValidationError("Enter a new password.");
  const current = password(body.currentPassword);
  const next = password(body.newPassword, { forSignup: true });
  if (current === next) throw new ValidationError("Choose a new password that is different from the current one.");
  return { current, next };
}
