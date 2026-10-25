import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { burnPasswordCheck, createSession, verifyPassword } from "@/lib/auth";
import { fail, json, readBody } from "@/lib/api";
import { ensureSeeded } from "@/db/seed";
import { syncDeadlineNotifications } from "@/lib/notifications";
import { clampOffset, syncInbox } from "@/lib/email-service";
import {
  clearLoginFailures,
  clientIpFromHeaders,
  lockoutMinutesLeft,
  recordLoginFailure,
  recordSecurityEvent,
} from "@/lib/security-events";
import { email as parseEmail, password as parsePassword, ValidationError } from "@/lib/validation";

export async function POST(request: Request) {
  await ensureSeeded();
  const ip = clientIpFromHeaders(request.headers);

  let email: string;
  let password: string;
  let tzOffset = 0;
  try {
    const body = await readBody(request);
    email = parseEmail(body.email);
    password = parsePassword(body.password);
    tzOffset = clampOffset(body.tzOffset);
  } catch (error) {
    return fail(error instanceof ValidationError ? error.message : "Invalid request.");
  }

  const locked = lockoutMinutesLeft(email);
  if (locked) return fail(`Too many failed attempts. This account is locked for ${locked} more minute(s).`, 429);

  const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  if (!user) {
    burnPasswordCheck(password);
    recordLoginFailure(email, ip);
    return fail("Those credentials don't match our records.", 401);
  }
  if (!verifyPassword(password, user.passwordHash)) {
    recordLoginFailure(email, ip);
    return fail("Those credentials don't match our records.", 401);
  }
  // Suspension is only revealed after a correct password, so guessers learn nothing.
  if (user.status !== "active") {
    recordSecurityEvent("suspended_login", ip, "/api/auth/login", email);
    return fail("This account has been suspended. Contact your administrator if you think this is a mistake.", 403);
  }

  clearLoginFailures(email);
  await createSession(user.id);
  await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, user.id));

  // On sign-in: read the student's inbox, extract events/lectures/deadlines, raise notifications.
  let inbox = { fetched: 0, analysed: 0, remindersCreated: 0 };
  try {
    inbox = await syncInbox(user.id, tzOffset);
    await syncDeadlineNotifications(user.id);
  } catch (error) {
    console.error("[login] inbox sync failed", error);
  }

  return json({ id: user.id, email: user.email, name: user.name, role: user.role, inbox });
}
