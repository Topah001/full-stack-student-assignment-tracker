import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { quizAttempts, quizzes } from "@/db/schema";
import { fail, json, parseId, withUser } from "@/lib/api";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: Request, ctx: Ctx) {
  return withUser(async (user) => {
    const id = parseId((await ctx.params).id);
    if (!id) return fail("Invalid quiz id.");
    const [quiz] = await db
      .select()
      .from(quizzes)
      .where(and(eq(quizzes.id, id), eq(quizzes.userId, user.id)))
      .limit(1);
    if (!quiz) return fail("Test not found.", 404);
    const attempts = await db
      .select()
      .from(quizAttempts)
      .where(and(eq(quizAttempts.quizId, id), eq(quizAttempts.userId, user.id)))
      .orderBy(desc(quizAttempts.createdAt));
    return json({ quiz, attempts });
  });
}

export async function DELETE(_request: Request, ctx: Ctx) {
  return withUser(async (user) => {
    const id = parseId((await ctx.params).id);
    if (!id) return fail("Invalid quiz id.");
    const [deleted] = await db
      .delete(quizzes)
      .where(and(eq(quizzes.id, id), eq(quizzes.userId, user.id)))
      .returning({ id: quizzes.id });
    if (!deleted) return fail("Test not found.", 404);
    return json({ ok: true });
  });
}
