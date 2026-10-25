import { asc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { assignments, courses } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { CoursesManager } from "@/components/courses-manager";
import type { CourseRow } from "@/lib/types";

export const dynamic = "force-dynamic";
export const metadata = { title: "Courses · StudyForge" };

export default async function CoursesPage() {
  const user = await getSessionUser();
  if (!user) return null;

  const rows = await db
    .select({
      course: courses,
      assignmentCount: sql<number>`count(${assignments.id})::int`,
      openCount: sql<number>`count(case when ${assignments.status} in ('todo','in_progress') then 1 end)::int`,
    })
    .from(courses)
    .leftJoin(assignments, eq(assignments.courseId, courses.id))
    .where(eq(courses.userId, user.id))
    .groupBy(courses.id)
    .orderBy(asc(courses.code));

  const list: CourseRow[] = rows.map((row) => ({
    ...row.course,
    assignmentCount: row.assignmentCount,
    openCount: row.openCount,
  }));

  return (
    <div className="space-y-5">
      <header>
        <h2 className="text-xl font-bold tracking-tight text-slate-900">Your modules</h2>
        <p className="mt-1 text-sm text-slate-600">
          Every assignment, note set and generated test hangs off a course so you can see where the term is heaviest.
        </p>
      </header>
      <CoursesManager initialCourses={list} />
    </div>
  );
}
