import { and, asc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { assignments, courses } from "@/db/schema";
import { fail, json, withUser, readBody } from "@/lib/api";
import { int, oneOf, text } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET() {
  return withUser(async (user) => {
    const rows = await db
      .select({
        id: courses.id,
        name: courses.name,
        code: courses.code,
        instructor: courses.instructor,
        color: courses.color,
        credits: courses.credits,
        createdAt: courses.createdAt,
        assignmentCount: sql<number>`count(${assignments.id})::int`,
        openCount: sql<number>`count(case when ${assignments.status} in ('todo','in_progress') then 1 end)::int`,
      })
      .from(courses)
      .leftJoin(assignments, eq(assignments.courseId, courses.id))
      .where(eq(courses.userId, user.id))
      .groupBy(courses.id)
      .orderBy(asc(courses.code));
    return json({ courses: rows });
  });
}

export async function POST(request: Request) {
  return withUser(async (user) => {
    const body = await readBody(request);
    for (const key of ["name", "code", "instructor"] as const) {
      if (body[key] !== undefined) body[key] = text(body[key], key, { max: key === "code" ? 20 : 120 });
    }
    if (body.color !== undefined) body.color = oneOf(body.color, ["indigo", "violet", "sky", "emerald", "amber", "rose"] as const, "indigo");
    if (body.credits !== undefined) body.credits = int(body.credits, "Credits", 0, 30, 3);
    const name = String(body.name ?? "").trim();
    const code = String(body.code ?? "").trim();
    if (name.length < 2) return fail("Course name is required.");
    if (!code) return fail("Course code is required.");

    const existing = await db
      .select({ id: courses.id })
      .from(courses)
      .where(and(eq(courses.userId, user.id), eq(courses.code, code)))
      .limit(1);
    if (existing.length) return fail("You already have a course with that code.", 409);

    const [course] = await db
      .insert(courses)
      .values({
        userId: user.id,
        name,
        code,
        instructor: String(body.instructor ?? "").trim(),
        color: String(body.color ?? "indigo"),
        credits: Number.isFinite(Number(body.credits)) ? Number(body.credits) : 3,
      })
      .returning();
    return json({ course }, 201);
  });
}
