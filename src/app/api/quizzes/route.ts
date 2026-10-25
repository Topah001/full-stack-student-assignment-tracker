import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { courses, notes, quizAttempts, quizzes } from "@/db/schema";
import { fail, json, ownedCourseId, readBody, withUser } from "@/lib/api";
import { isUuid, text } from "@/lib/validation";
import { generateQuiz, type Difficulty } from "@/lib/study-engine";
import { pushNotifications } from "@/lib/notifications";

export const dynamic = "force-dynamic";

export async function GET() {
  return withUser(async (user) => {
    const rows = await db
      .select({
        quiz: quizzes,
        courseName: courses.name,
        courseCode: courses.code,
        courseColor: courses.color,
        noteTitle: notes.title,
      })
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

    return json({
      quizzes: rows.map((r) => {
        const mine = attempts.filter((a) => a.quizId === r.quiz.id);
        const best = mine.reduce((acc, a) => Math.max(acc, a.total ? Math.round((a.score / a.total) * 100) : 0), 0);
        return {
          ...r.quiz,
          course: r.courseName ? { name: r.courseName, code: r.courseCode, color: r.courseColor } : null,
          noteTitle: r.noteTitle,
          attemptCount: mine.length,
          bestScore: best,
        };
      }),
      attempts: attempts.slice(0, 20),
    });
  });
}

export async function POST(request: Request) {
  return withUser(async (user) => {
    const body = await readBody(request);
    if (body.noteId && !isUuid(body.noteId)) return fail("Invalid note.");
    const noteId = body.noteId ? String(body.noteId) : null;
    const count = Number(body.count ?? 6) || 6;
    const difficulty = (["quick", "mixed", "deep"].includes(String(body.difficulty))
      ? String(body.difficulty)
      : "mixed") as Difficulty;

    let title = text(body.title, "Title", { max: 160 });
    let content = text(body.content, "Content", { max: 60_000 });
    let courseId: string | null = await ownedCourseId(user.id, body.courseId);

    if (noteId) {
      const [note] = await db.select().from(notes).where(eq(notes.id, noteId)).limit(1);
      if (!note || note.userId !== user.id) return fail("Note not found.", 404);
      content = note.content;
      title = title || note.title;
      courseId = courseId ?? note.courseId;
    }

    if (content.trim().length < 120) return fail("Not enough note content to build a test.");

    const questions = generateQuiz(title || "Practice test", content, { count, difficulty });
    if (!questions.length) return fail("Could not build questions from that material. Try richer notes.");

    const [quiz] = await db
      .insert(quizzes)
      .values({ userId: user.id, noteId, courseId, title: `${title} — ${difficulty} test`, difficulty, questions })
      .returning();

    await pushNotifications([
      {
        userId: user.id,
        type: "quiz",
        title: `New ${difficulty} test ready`,
        body: `${questions.length} questions generated from “${title}”.`,
        href: `/dashboard/tests/${quiz.id}`,
        dedupeKey: `quiz:${quiz.id}`,
      },
    ]);

    return json({ quiz }, 201);
  });
}
