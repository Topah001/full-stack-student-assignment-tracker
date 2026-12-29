import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { createSession, getSessionUser, hashPassword } from "@/lib/auth";
import { fail, json, withUser } from "@/lib/api";
import { createStarterWorkspace } from "@/lib/onboarding";
import { GUEST_TRIAL_DAYS, REGISTERED_TRIAL_DAYS, trialStatus } from "@/lib/trial";

export const dynamic = "force-dynamic";

/**
 * Start the 3-day free trial for an unregistered visitor.
 * Creates a temporary workspace (not a real account — the password is unusable) so the guest can
 * use the full app for three days without signing up. Registering later claims this same workspace,
 * so nothing they created is lost, and their trial restarts as 30 days.
 */
export async function POST() {
  const current = await getSessionUser();
  if (current) return fail("You're already signed in — your trial status is on the /trial page.");

  const token = randomBytes(8).toString("hex");
  const endsAt = new Date(Date.now() + GUEST_TRIAL_DAYS * 86_400_000);

  const [guest] = await db
    .insert(users)
    .values({
      email: `guest-${token}@trial.studyforge.app`,
      name: "Guest Student",
      passwordHash: hashPassword(randomBytes(32).toString("hex")), // unusable by design
      institution: "",
      program: "Guest trial · not yet registered",
      trialKind: "guest",
      trialEndsAt: endsAt,
    })
    .returning({ id: users.id, email: users.email });

  await createStarterWorkspace(guest.id);
  await createSession(guest.id);

  return json({ trialDays: GUEST_TRIAL_DAYS, endsAt: endsAt.toISOString() }, 201);
}

/**
 * Give an expired registered account another free period. There is no way to pay yet, so refusing
 * would lock students out of their own work. Guests register instead, which keeps their workspace.
 */
export async function PATCH() {
  return withUser(
    async (user) => {
      const trial = trialStatus(user);
      if (trial.kind === "guest") return fail("Register for free to keep your workspace.", 403);
      if (!trial.expired) return fail("Your trial is still running.");
      const endsAt = new Date(Date.now() + REGISTERED_TRIAL_DAYS * 86_400_000);
      await db
        .update(users)
        .set({ trialKind: "registered", trialEndsAt: endsAt })
        .where(eq(users.id, user.id));
      return json({ trialDays: REGISTERED_TRIAL_DAYS, endsAt: endsAt.toISOString() });
    },
    { allowTrialExpired: true },
  );
}
