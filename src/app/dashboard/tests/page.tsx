import { asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { courses, notes, quizAttempts, quizzes } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { TestsManager } from "@/components/tests-manager";
import type { AttemptRow, NoteRow, QuizRow } from "@/lib/types";

export const dynamic = "force-dynamic";
export const metadata = { title: "Practice tests · StudyForge" };

export default async function TestsPage() {
  const user = await getSessionUser();
  if (!user) return null;

  const rows = await db
    .select({ quiz: quizzes, courseName: courses.name, courseCode: courses.code, courseColor: courses.color, noteTitle: notes.title })
    .from(quizzes)
    .leftJoin(courses, eq(courses.id, quizzes.courseId))
    .leftJoin(notes, eq(notes.id, quizzes.noteId))
    .where(eq(quizzes.userId, user.id))
    .orderBy(desc(quizzes.createdAt));

  const attempts = await db
    .select()
    .from(quizAttempts)
    .where(eq(quizAttempts.userId, user.id))
    .orderBy(desc(quizAttempts.createdAt));

  const noteRows = await db
    .select({ id: notes.id, title: notes.title, wordCount: notes.wordCount, courseName: courses.name, courseCode: courses.code, courseColor: courses.color })
    .from(notes)
    .leftJoin(courses, eq(courses.id, notes.courseId))
    .where(eq(notes.userId, user.id))
    .orderBy(asc(notes.title));

  const list: QuizRow[] = rows.map((row) => {
    const mine = attempts.filter((a) => a.quizId === row.quiz.id);
    const best = mine.reduce((acc, a) => Math.max(acc, a.total ? Math.round((a.score / a.total) * 100) : 0), 0);
    return {
      ...row.quiz,
      course: row.courseName ? { name: row.courseName, code: row.courseCode, color: row.courseColor } : null,
      noteTitle: row.noteTitle,
      attemptCount: mine.length,
      bestScore: best,
    };
  });

  const noteList: Pick<NoteRow, "id" | "title" | "wordCount" | "course">[] = noteRows.map((row) => ({
    id: row.id,
    title: row.title,
    wordCount: row.wordCount,
    course: row.courseName ? { name: row.courseName, code: row.courseCode, color: row.courseColor } : null,
  }));

  const attemptList: AttemptRow[] = attempts.map((a) => ({ ...a, createdAt: a.createdAt.toISOString() }));

  return (
    <div className="space-y-5">
      <header>
        <h2 className="text-xl font-bold tracking-tight text-slate-900">Practice tests</h2>
        <p className="mt-1 text-sm text-slate-600">
          Active recall beats re-reading. Tests are generated from your notes, graded instantly with explanations and
          tracked so you can see what&apos;s sticking.
        </p>
      </header>
      <TestsManager initialQuizzes={list} notes={noteList} attempts={attemptList} />
    </div>
  );
}
