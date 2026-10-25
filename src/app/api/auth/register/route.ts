import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { createSession, getSessionUser, hashPassword } from "@/lib/auth";
import { fail, json, readBody } from "@/lib/api";
import { createStarterWorkspace } from "@/lib/onboarding";
import { REGISTERED_TRIAL_DAYS, trialStatus } from "@/lib/trial";
import { ensureSeeded } from "@/db/seed";
import { clampOffset, syncInbox } from "@/lib/email-service";
import { email as parseEmail, password as parsePassword, text, ValidationError } from "@/lib/validation";

export async function POST(request: Request) {
  await ensureSeeded();

  let input: { email: string; name: string; password: string; institution: string; program: string; tzOffset: number };
  try {
    const body = await readBody(request);
    input = {
      email: parseEmail(body.email),
      name: text(body.name, "Name", { required: true, min: 2, max: 80 }),
      password: parsePassword(body.password, { forSignup: true }),
      institution: text(body.institution, "Institution", { max: 120 }),
      program: text(body.program, "Programme", { max: 120 }),
      tzOffset: clampOffset(body.tzOffset),
    };
  } catch (error) {
    return fail(error instanceof ValidationError ? error.message : "Invalid request.");
  }

  const existing = await db.select({ id: users.id }).from(users).where(eq(users.email, input.email)).limit(1);
  if (existing.length) return fail("An account with that email already exists.", 409);

  const trialEndsAt = new Date(Date.now() + REGISTERED_TRIAL_DAYS * 86_400_000);

  // Claiming a guest trial: this browser already has a guest workspace, so upgrade it in place
  // instead of creating a second workspace — every assignment, note and reminder they made is kept.
  const guest = await getSessionUser();
  if (guest && guest.trialKind === "guest" && guest.status === "active") {
    const [claimed] = await db
      .update(users)
      .set({
        email: input.email,
        name: input.name,
        passwordHash: hashPassword(input.password),
        institution: input.institution,
        program: input.program,
        trialKind: "registered",
        trialEndsAt,
      })
      .where(eq(users.id, guest.id))
      .returning({ id: users.id, email: users.email, name: users.name });
    await createSession(claimed.id);
    return json({ id: claimed.id, email: claimed.email, name: claimed.name, claimedGuestWorkspace: true }, 201);
  }

  const [user] = await db
    .insert(users)
    .values({
      email: input.email,
      name: input.name,
      passwordHash: hashPassword(input.password),
      institution: input.institution,
      program: input.program,
      trialKind: "registered",
      trialEndsAt,
    })
    .returning();

  await createStarterWorkspace(user.id);
  await createSession(user.id);

  try {
    await syncInbox(user.id, input.tzOffset);
  } catch (error) {
    console.error("[register] inbox sync failed", error);
  }

  return json({ id: user.id, email: user.email, name: user.name }, 201);
}
