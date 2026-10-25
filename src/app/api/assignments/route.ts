import { and, asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { assignments, courses } from "@/db/schema";
import { json, ownedCourseId, readBody, withUser } from "@/lib/api";
import { isUuid, text } from "@/lib/validation";
import { pushNotifications, syncDeadlineNotifications } from "@/lib/notifications";

export const dynamic = "force-dynamic";

const STATUSES = ["todo", "in_progress", "submitted", "graded"];

export async function GET(request: Request) {
  return withUser(async (user) => {
    const url = new URL(request.url);
    const status = url.searchParams.get("status");
    const courseId = url.searchParams.get("courseId");

    const filters = [eq(assignments.userId, user.id)];
    if (status && STATUSES.includes(status)) filters.push(eq(assignments.status, status));
    if (isUuid(courseId)) filters.push(eq(assignments.courseId, courseId));

    const rows = await db
      .select({
        assignment: assignments,
        courseName: courses.name,
        courseCode: courses.code,
        courseColor: courses.color,
      })
      .from(assignments)
      .leftJoin(courses, eq(courses.id, assignments.courseId))
      .where(and(...filters))
      .orderBy(asc(assignments.status), asc(assignments.dueAt), desc(assignments.createdAt));

    return json({ assignments: rows.map((r) => ({ ...r.assignment, course: r.courseName ? { name: r.courseName, code: r.courseCode, color: r.courseColor } : null })) });
  });
}

export async function POST(request: Request) {
  return withUser(async (user) => {
    const body = await readBody(request);
    const title = text(body.title, "Title", { required: true, min: 3, max: 160 });
    const courseId = await ownedCourseId(user.id, body.courseId);
    body.description = text(body.description, "Description", { max: 4000 });

    const dueAtRaw = body.dueAt ? new Date(String(body.dueAt)) : null;
    const dueAt = dueAtRaw && !Number.isNaN(dueAtRaw.getTime()) ? dueAtRaw : null;
    const status = STATUSES.includes(String(body.status)) ? String(body.status) : "todo";
    const progress = Math.max(0, Math.min(100, Number(body.progress ?? 0) || 0));

    const [assignment] = await db
      .insert(assignments)
      .values({
        userId: user.id,
        courseId,
        title,
        description: String(body.description ?? ""),
        type: String(body.type ?? "homework"),
        status,
        priority: String(body.priority ?? "medium"),
        progress: status === "graded" || status === "submitted" ? 100 : progress,
        estimatedHours: Number(body.estimatedHours ?? 2) || 2,
        dueAt,
        grade: body.grade === null || body.grade === undefined || body.grade === "" ? null : Number(body.grade),
        completedAt: status === "submitted" || status === "graded" ? new Date() : null,
      })
      .returning();

    if (dueAt) await syncDeadlineNotifications(user.id);
    await pushNotifications([
      {
        userId: user.id,
        type: "progress",
        title: `Added: ${title}`,
        body: dueAt ? `Tracking it now — due ${dueAt.toLocaleDateString("en-US", { month: "short", day: "numeric" })}.` : "Tracking it now.",
        href: "/dashboard/assignments",
        dedupeKey: `created:${assignment.id}`,
      },
    ]);

    return json({ assignment }, 201);
  });
}
