import { desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { assignments, notes, sessions, users } from "@/db/schema";
import { fail, json, parseId, readBody } from "@/lib/api";
import { audit, otherActiveAdmins, withAdmin } from "@/lib/admin";
import { lockoutMinutesLeft, unlockAccount } from "@/lib/security-events";
import { text } from "@/lib/validation";

type Ctx = { params: Promise<{ id: string }> };

const ACTIONS = ["promote", "demote", "suspend", "reactivate", "signout", "unlock"] as const;
type Action = (typeof ACTIONS)[number];

const PUBLIC_FIELDS = {
  id: users.id,
  email: users.email,
  name: users.name,
  role: users.role,
  status: users.status,
  institution: users.institution,
  program: users.program,
  createdAt: users.createdAt,
  lastLoginAt: users.lastLoginAt,
};

async function loadUser(id: string) {
  const [row] = await db.select(PUBLIC_FIELDS).from(users).where(eq(users.id, id)).limit(1);
  return row ?? null;
}

/** Account detail for the admin's "Manage" panel. Shows counts and titles only, never note or email contents. */
export async function GET(request: Request, ctx: Ctx) {
  return withAdmin(request, async () => {
    const id = parseId((await ctx.params).id);
    if (!id) return fail("Invalid user id.");
    const user = await loadUser(id);
    if (!user) return fail("User not found.", 404);

    const statsResult = await db.execute(sql`
      select
        (select count(*) from assignments where user_id = ${id})::int as assignments,
        (select count(*) from assignments where user_id = ${id} and status in ('todo','in_progress'))::int as open_assignments,
        (select count(*) from notes where user_id = ${id})::int as notes,
        (select count(*) from quizzes where user_id = ${id})::int as quizzes,
        (select count(*) from quiz_attempts where user_id = ${id})::int as attempts,
        (select coalesce(round(avg(score::numeric / nullif(total, 0)) * 100), 0) from quiz_attempts where user_id = ${id})::int as avg_score,
        (select count(*) from emails where user_id = ${id})::int as emails,
        (select count(*) from reminders where user_id = ${id})::int as reminders,
        (select count(*) from sessions where user_id = ${id} and expires_at > now())::int as sessions
    `);
    const row = (statsResult.rows[0] ?? {}) as Record<string, unknown>;
    const n = (key: string) => Number(row[key] ?? 0);

    const recentAssignments = await db
      .select({ id: assignments.id, title: assignments.title, status: assignments.status, progress: assignments.progress })
      .from(assignments)
      .where(eq(assignments.userId, id))
      .orderBy(desc(assignments.updatedAt))
      .limit(5);
    const recentNotes = await db
      .select({ id: notes.id, title: notes.title, wordCount: notes.wordCount })
      .from(notes)
      .where(eq(notes.userId, id))
      .orderBy(desc(notes.createdAt))
      .limit(5);

    return json({
      user: { ...user, assignments: n("assignments"), notes: n("notes"), sessions: n("sessions") },
      stats: {
        assignments: n("assignments"),
        openAssignments: n("open_assignments"),
        notes: n("notes"),
        quizzes: n("quizzes"),
        attempts: n("attempts"),
        avgScore: n("avg_score"),
        emails: n("emails"),
        reminders: n("reminders"),
        sessions: n("sessions"),
      },
      recentAssignments,
      recentNotes,
      lockedMinutes: lockoutMinutesLeft(user.email),
    });
  });
}

export async function PATCH(request: Request, ctx: Ctx) {
  return withAdmin(request, async (admin, ip) => {
    const id = parseId((await ctx.params).id);
    if (!id) return fail("Invalid user id.");
    const body = await readBody(request);
    const action = body.action as Action;
    if (!ACTIONS.includes(action)) return fail("Unknown action.");

    const target = await loadUser(id);
    if (!target) return fail("User not found.", 404);
    if (target.id === admin.id && action !== "unlock") {
      return fail("You can't change your own account from the admin portal. Ask another admin.", 403);
    }
    const label = { type: "user", id: target.id, label: target.email };

    switch (action) {
      case "promote": {
        if (target.role === "admin") return fail("This user is already an admin.");
        if (target.status !== "active") return fail("Reactivate the account before granting admin access.");
        await db.update(users).set({ role: "admin" }).where(eq(users.id, id));
        await audit(admin, ip, "user.promote", label);
        return json({ message: `${target.name} now has admin access.` });
      }
      case "demote": {
        if (target.role !== "admin") return fail("This user isn't an admin.");
        if ((await otherActiveAdmins(id)) === 0) return fail("At least one active admin must remain.", 409);
        await db.update(users).set({ role: "student" }).where(eq(users.id, id));
        await audit(admin, ip, "user.demote", label);
        return json({ message: `Admin access removed from ${target.name}.` });
      }
      case "suspend": {
        if (target.status === "suspended") return fail("This account is already suspended.");
        if (target.role === "admin" && (await otherActiveAdmins(id)) === 0) {
          return fail("You can't suspend the last active admin.", 409);
        }
        const reason = text(body.reason, "Reason", { max: 300 });
        await db.update(users).set({ status: "suspended" }).where(eq(users.id, id));
        const ended = await db.delete(sessions).where(eq(sessions.userId, id)).returning({ token: sessions.token });
        await audit(admin, ip, "user.suspend", label, { reason: reason || "No reason given", sessionsEnded: ended.length });
        return json({ message: `${target.name} was suspended and signed out of ${ended.length} session(s).` });
      }
      case "reactivate": {
        if (target.status === "active") return fail("This account is already active.");
        await db.update(users).set({ status: "active" }).where(eq(users.id, id));
        await audit(admin, ip, "user.reactivate", label);
        return json({ message: `${target.name} can sign in again.` });
      }
      case "signout": {
        const ended = await db.delete(sessions).where(eq(sessions.userId, id)).returning({ token: sessions.token });
        await audit(admin, ip, "user.signout", label, { sessionsEnded: ended.length });
        return json({ message: `Ended ${ended.length} session(s) for ${target.name}.` });
      }
      case "unlock": {
        const wasLocked = unlockAccount(target.email);
        if (wasLocked) await audit(admin, ip, "user.unlock", label);
        return json({ message: wasLocked ? `${target.email} can try signing in again.` : "This account wasn't locked." });
      }
    }
    return fail("Unknown action.");
  });
}

/** Permanently deletes the account and all its data. Requires typing the email to confirm. */
export async function DELETE(request: Request, ctx: Ctx) {
  return withAdmin(request, async (admin, ip) => {
    const id = parseId((await ctx.params).id);
    if (!id) return fail("Invalid user id.");
    const target = await loadUser(id);
    if (!target) return fail("User not found.", 404);
    if (target.id === admin.id) return fail("You can't delete your own account.", 403);

    const body = await readBody(request);
    if (String(body.confirmEmail ?? "").trim().toLowerCase() !== target.email) {
      return fail("Type the user's email address exactly to confirm.");
    }
    if (target.role === "admin" && (await otherActiveAdmins(id)) === 0) {
      return fail("You can't delete the last active admin.", 409);
    }

    await db.delete(users).where(eq(users.id, id));
    await audit(admin, ip, "user.delete", { type: "user", id: target.id, label: target.email }, { name: target.name, role: target.role });
    return json({ ok: true });
  });
}
