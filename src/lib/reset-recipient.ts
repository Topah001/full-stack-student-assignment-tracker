import { ALL_DEMO_STUDENT_EMAILS } from "@/lib/demo-credentials";

type Account = { email: string; role: string; status: string; trialKind: string };

/**
 * Where a reset link for this account may be sent, or null for nowhere.
 *
 * Addresses at studyforge.app are made-up sign-in names, and that domain may belong to someone
 * else, so nothing is ever mailed there. The built-in admin uses one, so its link goes to the
 * owner's own mailbox instead.
 */
export function resetRecipient(user: Account, ownerEmail: string): string | null {
  if (user.status !== "active" || user.trialKind === "guest") return null;
  if (ALL_DEMO_STUDENT_EMAILS.includes(user.email)) return null;
  if (/@(.+\.)?studyforge\.app$/i.test(user.email)) return user.role === "admin" ? ownerEmail || null : null;
  return user.email;
}
