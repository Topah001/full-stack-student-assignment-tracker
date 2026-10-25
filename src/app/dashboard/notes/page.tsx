import { asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { courses, notes } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { NotesManager } from "@/components/notes-manager";
import type { CourseRow, NoteRow } from "@/lib/types";

export const dynamic = "force-dynamic";
export const metadata = { title: "Notes · StudyForge" };

export default async function NotesPage() {
  const user = await getSessionUser();
  if (!user) return null;

  const rows = await db
    .select({ note: notes, courseName: courses.name, courseCode: courses.code, courseColor: courses.color })
    .from(notes)
    .leftJoin(courses, eq(courses.id, notes.courseId))
    .where(eq(notes.userId, user.id))
    .orderBy(desc(notes.createdAt));

  const courseRows = await db.select().from(courses).where(eq(courses.userId, user.id)).orderBy(asc(courses.code));

  const list: NoteRow[] = rows.map((row) => ({
    ...row.note,
    createdAt: row.note.createdAt.toISOString(),
    updatedAt: row.note.updatedAt.toISOString(),
    course: row.courseName ? { name: row.courseName, code: row.courseCode, color: row.courseColor } : null,
  }));

  const courseList: CourseRow[] = courseRows.map((course) => ({ ...course, assignmentCount: 0, openCount: 0 }));

  return (
    <div className="space-y-5">
      <header>
        <h2 className="text-xl font-bold tracking-tight text-slate-900">Note intelligence</h2>
        <p className="mt-1 text-sm text-slate-600">
          Upload a document or paste a lecture to get an extractive summary, the key points worth memorising, the
          concepts that repeat, and YouTube explainers matched to each topic.
        </p>
      </header>
      <NotesManager initialNotes={list} courses={courseList} />
    </div>
  );
}
