import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { assignments } from "@/db/schema";
import { fail, json, ownedCourseId, parseId, readBody, withUser } from "@/lib/api";
import { text } from "@/lib/validation";
import { pushNotifications, syncDeadlineNotifications } from "@/lib/notifications";

type Ctx = { params: Promise<{ id: string }> };
const STATUSES = ["todo", "in_progress", "submitted", "graded"];

export async function PATCH(request: Request, ctx: Ctx) {
  return withUser(async (user) => {
    const id = parseId((await ctx.params).id);
    if (!id) return fail("Invalid assignment id.");
    const body = await readBody(request);
    if (body.title !== undefined) body.title = text(body.title, "Title", { required: true, min: 3, max: 160 });
    if (body.description !== undefined) body.description = text(body.description, "Description", { max: 4000 });
    const courseIdPatch = body.courseId !== undefined ? await ownedCourseId(user.id, body.courseId) : undefined;

    const [current] = await db
      .select()
      .from(assignments)
      .where(and(eq(assignments.id, id), eq(assignments.userId, user.id)))
      .limit(1);
    if (!current) return fail("Assignment not found.", 404);

    const nextStatus = body.status !== undefined ? String(body.status) : current.status;
    if (!STATUSES.includes(nextStatus)) return fail("Unknown status.");

    let progress = body.progress !== undefined ? Math.max(0, Math.min(100, Number(body.progress) || 0)) : current.progress;
    if (nextStatus === "submitted" || nextStatus === "graded") progress = 100;
    if (progress === 100 && nextStatus === "in_progress") progress = 100;

    const dueAt =
      body.dueAt === null ? null : body.dueAt !== undefined ? new Date(String(body.dueAt)) : current.dueAt;
    const validDue = dueAt && !Number.isNaN(dueAt.getTime()) ? dueAt : null;

    const [assignment] = await db
      .update(assignments)
      .set({
        courseId: courseIdPatch !== undefined ? courseIdPatch : current.courseId,
        title: body.title !== undefined ? String(body.title).trim() || current.title : current.title,
        description: body.description !== undefined ? String(body.description) : current.description,
        type: body.type !== undefined ? String(body.type) : current.type,
        status: nextStatus,
        priority: body.priority !== undefined ? String(body.priority) : current.priority,
        progress,
        estimatedHours: body.estimatedHours !== undefined ? Number(body.estimatedHours) || current.estimatedHours : current.estimatedHours,
        dueAt: validDue,
        grade:
          body.grade === null || body.grade === ""
            ? null
            : body.grade !== undefined
              ? Number(body.grade)
              : current.grade,
        completedAt:
          nextStatus === "submitted" || nextStatus === "graded"
            ? (current.completedAt ?? new Date())
            : null,
        updatedAt: new Date(),
      })
      .where(and(eq(assignments.id, id), eq(assignments.userId, user.id)))
      .returning();

    const events: Parameters<typeof pushNotifications>[0] = [];

    if (current.status !== nextStatus) {
      if (nextStatus === "submitted") {
        events.push({
          userId: user.id,
          type: "progress",
          title: `Submitted: ${assignment.title}`,
          body: "Marked as submitted. Nice work clearing that one.",
          href: "/dashboard/assignments",
          dedupeKey: `submitted:${assignment.id}`,
        });
      } else if (nextStatus === "graded" && assignment.grade !== null) {
        events.push({
          userId: user.id,
          type: "grade",
          title: `Graded: ${assignment.title}`,
          body: `You scored ${assignment.grade}%.`,
          href: "/dashboard/assignments",
          dedupeKey: `graded:${assignment.id}:${assignment.grade}`,
        });
      } else if (nextStatus === "in_progress") {
        events.push({
          userId: user.id,
          type: "progress",
          title: `Started: ${assignment.title}`,
          body: "You've moved this into in progress.",
          href: "/dashboard/assignments",
          dedupeKey: `started:${assignment.id}`,
        });
      }
    }

    if (progress !== current.progress && nextStatus !== "graded") {
      const milestone = [25, 50, 75, 100].find((m) => current.progress < m && progress >= m);
      if (milestone) {
        events.push({
          userId: user.id,
          type: "progress",
          title: `${assignment.title} is ${milestone}% done`,
          body:
            milestone === 100
              ? "Ready to mark as submitted whenever you are."
              : `Momentum check: ${100 - milestone}% to go.`,
          href: "/dashboard/assignments",
          dedupeKey: `milestone:${assignment.id}:${milestone}`,
        });
      }
    }

    await pushNotifications(events);
    if (validDue) await syncDeadlineNotifications(user.id);

    return json({ assignment });
  });
}

export async function DELETE(_request: Request, ctx: Ctx) {
  return withUser(async (user) => {
    const id = parseId((await ctx.params).id);
    if (!id) return fail("Invalid assignment id.");
    const [deleted] = await db
      .delete(assignments)
      .where(and(eq(assignments.id, id), eq(assignments.userId, user.id)))
      .returning({ id: assignments.id });
    if (!deleted) return fail("Assignment not found.", 404);
    return json({ ok: true });
  });
}
