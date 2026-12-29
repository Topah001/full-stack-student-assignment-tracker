import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { quizAttempts, quizzes } from "@/db/schema";
import { readOptionalJsonObject } from "@/lib/request-body";
import { fail, json, parseId, withUser } from "@/lib/api";
import { gradeAnswer } from "@/lib/study-engine";
import { pushNotifications } from "@/lib/notifications";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(request: Request, ctx: Ctx) {
  return withUser(async (user) => {
    const id = parseId((await ctx.params).id);
    if (!id) return fail("Invalid quiz id.");
    const body = (await readOptionalJsonObject(request)) as { answers?: Record<string, string> };
    const raw = body.answers && typeof body.answers === "object" && !Array.isArray(body.answers) ? body.answers : {};
    const answers: Record<string, string> = {};
    for (const [key, value] of Object.entries(raw).slice(0, 50)) {
      if (typeof value === "string") answers[key.slice(0, 40)] = value.slice(0, 2000);
    }

    const [quiz] = await db
      .select()
      .from(quizzes)
      .where(and(eq(quizzes.id, id), eq(quizzes.userId, user.id)))
      .limit(1);
    if (!quiz) return fail("Test not found.", 404);

    const graded = quiz.questions.map((question) => {
      const response = answers[question.id] ?? "";
      const result = gradeAnswer(question, response);
      return {
        questionId: question.id,
        prompt: question.prompt,
        response,
        answer: question.answer,
        type: question.type,
        correct: result.correct,
        partial: result.partial,
        feedback: result.feedback,
        points: question.points,
      };
    });

    const answered = graded.filter((g) => g.response.trim().length > 0);
    const score = answered.filter((g) => g.correct).length;
    const total = quiz.questions.length;

    const [attempt] = await db
      .insert(quizAttempts)
      .values({ quizId: quiz.id, userId: user.id, score, total, answers })
      .returning();

    const percent = total ? Math.round((score / total) * 100) : 0;
    const [previous] = await db
      .select({ best: sql<number>`coalesce(max(round((${quizAttempts.score}::numeric / nullif(${quizAttempts.total},0)) * 100)),0)::int` })
      .from(quizAttempts)
      .where(and(eq(quizAttempts.quizId, quiz.id), eq(quizAttempts.userId, user.id), sql`${quizAttempts.id} <> ${attempt.id}`));

    await pushNotifications([
      {
        userId: user.id,
        type: "quiz",
        title: `Scored ${percent}% on ${quiz.title}`,
        body:
          percent >= 80
            ? "Strong recall — this material is exam ready."
            : `Best so far: ${previous?.best ?? 0}%. Review the flagged explanations and retake.`,
        href: `/dashboard/tests/${quiz.id}`,
        dedupeKey: `attempt:${attempt.id}`,
      },
    ]);

    return json({ attempt, graded, percent, previousBest: previous?.best ?? 0 }, 201);
  });
}
