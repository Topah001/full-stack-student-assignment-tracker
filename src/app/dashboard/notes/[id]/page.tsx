import { and, asc, desc, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db } from "@/db";
import { courses, notes, quizzes } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { isUuid } from "@/lib/validation";
import { NoteDetail } from "@/components/note-detail";
import type { CourseRow, NoteRow } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function NoteDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return null;
  const { id } = await params;
  if (!isUuid(id)) notFound();

  const [note] = await db
    .select({ note: notes, courseName: courses.name, courseCode: courses.code, courseColor: courses.color })
    .from(notes)
    .leftJoin(courses, eq(courses.id, notes.courseId))
    .where(and(eq(notes.id, id), eq(notes.userId, user.id)))
    .limit(1);

  if (!note) notFound();

  const related = await db
    .select({ id: quizzes.id, title: quizzes.title, difficulty: quizzes.difficulty, questions: quizzes.questions })
    .from(quizzes)
    .where(and(eq(quizzes.noteId, id), eq(quizzes.userId, user.id)))
    .orderBy(desc(quizzes.createdAt));

  const courseRows = await db.select().from(courses).where(eq(courses.userId, user.id)).orderBy(asc(courses.code));

  const noteRow: NoteRow = {
    ...note.note,
    createdAt: note.note.createdAt.toISOString(),
    updatedAt: note.note.updatedAt.toISOString(),
    course: note.courseName ? { name: note.courseName, code: note.courseCode, color: note.courseColor } : null,
  };

  const courseList: CourseRow[] = courseRows.map((course) => ({ ...course, assignmentCount: 0, openCount: 0 }));

  return <NoteDetail note={noteRow} quizzes={related} courses={courseList} />;
}
