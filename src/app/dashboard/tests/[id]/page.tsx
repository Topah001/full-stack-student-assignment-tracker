import { and, eq, sql } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db } from "@/db";
import { courses, quizAttempts, quizzes } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { isUuid } from "@/lib/validation";
import { QuizRunner, type RunnerQuestion } from "@/components/quiz-runner";
import type { CourseRef } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function QuizPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return null;
  const { id } = await params;
  if (!isUuid(id)) notFound();

  const [row] = await db
    .select({ quiz: quizzes, courseName: courses.name, courseCode: courses.code, courseColor: courses.color })
    .from(quizzes)
    .leftJoin(courses, eq(courses.id, quizzes.courseId))
    .where(and(eq(quizzes.id, id), eq(quizzes.userId, user.id)))
    .limit(1);

  if (!row) notFound();

  const [attemptStats] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(quizAttempts)
    .where(and(eq(quizAttempts.quizId, id), eq(quizAttempts.userId, user.id)));

  const questions: RunnerQuestion[] = (row.quiz.questions ?? []).map((question) => ({
    id: question.id,
    type: question.type,
    prompt: question.prompt,
    options: question.options ?? [],
    topic: question.topic,
    points: question.points,
  }));

  const course: CourseRef = row.courseName
    ? { name: row.courseName, code: row.courseCode, color: row.courseColor }
    : null;

  return (
    <QuizRunner
      quiz={{
        id: row.quiz.id,
        title: row.quiz.title,
        difficulty: row.quiz.difficulty,
        attemptCount: attemptStats?.count ?? 0,
        bestScore: 0,
      }}
      questions={questions}
      course={course}
    />
  );
}
