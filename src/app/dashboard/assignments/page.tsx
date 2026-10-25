import { asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { assignments, courses } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { AssignmentsManager } from "@/components/assignments-manager";
import type { AssignmentRow, CourseRow } from "@/lib/types";

export const dynamic = "force-dynamic";
export const metadata = { title: "Assignments · StudyForge" };

export default async function AssignmentsPage({
  searchParams,
}: {
  searchParams: Promise<{ courseId?: string }>;
}) {
  const user = await getSessionUser();
  if (!user) return null;
  const { courseId } = await searchParams;

  const rows = await db
    .select({ assignment: assignments, courseName: courses.name, courseCode: courses.code, courseColor: courses.color })
    .from(assignments)
    .leftJoin(courses, eq(courses.id, assignments.courseId))
    .where(eq(assignments.userId, user.id))
    .orderBy(asc(assignments.status), asc(assignments.dueAt), desc(assignments.createdAt));

  const courseRows = await db
    .select()
    .from(courses)
    .where(eq(courses.userId, user.id))
    .orderBy(asc(courses.code));

  const list: AssignmentRow[] = rows.map((r) => ({
    ...r.assignment,
    course: r.courseName ? { name: r.courseName, code: r.courseCode, color: r.courseColor } : null,
  }));

  const courseList: CourseRow[] = courseRows.map((course) => ({
    ...course,
    assignmentCount: 0,
    openCount: 0,
  }));

  const requestedCourse = courseList.some((course) => course.id === courseId) ? (courseId as string) : "all";

  return (
    <div className="space-y-5">
      <header>
        <h2 className="text-xl font-bold tracking-tight text-slate-900">Assignment tracker</h2>
        <p className="mt-1 text-sm text-slate-600">
          Move work through the pipeline, slide progress as you go, and StudyForge posts milestone + deadline
          notifications automatically.
        </p>
      </header>
      <AssignmentsManager initialAssignments={list} courses={courseList} initialCourseFilter={requestedCourse} />
    </div>
  );
}
