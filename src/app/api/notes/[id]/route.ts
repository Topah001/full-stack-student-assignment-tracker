import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { notes, quizzes } from "@/db/schema";
import { fail, json, ownedCourseId, parseId, readBody, withUser } from "@/lib/api";
import { text } from "@/lib/validation";
import { generateQuiz, recommendVideos, summarizeNote } from "@/lib/study-engine";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: Request, ctx: Ctx) {
  return withUser(async (user) => {
    const id = parseId((await ctx.params).id);
    if (!id) return fail("Invalid note id.");
    const [note] = await db
      .select()
      .from(notes)
      .where(and(eq(notes.id, id), eq(notes.userId, user.id)))
      .limit(1);
    if (!note) return fail("Note not found.", 404);
    const related = await db
      .select()
      .from(quizzes)
      .where(and(eq(quizzes.noteId, id), eq(quizzes.userId, user.id)))
      .orderBy(desc(quizzes.createdAt));
    return json({ note, quizzes: related });
  });
}

export async function PATCH(request: Request, ctx: Ctx) {
  return withUser(async (user) => {
    const id = parseId((await ctx.params).id);
    if (!id) return fail("Invalid note id.");
    const body = await readBody(request);
    const courseIdPatch = body.courseId !== undefined ? await ownedCourseId(user.id, body.courseId) : undefined;

    const [current] = await db
      .select()
      .from(notes)
      .where(and(eq(notes.id, id), eq(notes.userId, user.id)))
      .limit(1);
    if (!current) return fail("Note not found.", 404);

    const content = body.content !== undefined ? text(body.content, "Note content", { required: true, min: 120, max: 60_000 }) : current.content;
    const title = body.title !== undefined ? text(body.title, "Title", { required: true, min: 2, max: 160 }) : current.title;
    const contentChanged = content !== current.content || title !== current.title;

    if (!contentChanged) {
      const [note] = await db
        .update(notes)
        .set({ courseId: courseIdPatch !== undefined ? courseIdPatch : current.courseId })
        .where(eq(notes.id, id))
        .returning();
      return json({ note });
    }

    const summary = summarizeNote(content);
    const topics = summary.topics.length ? summary.topics : [title];
    const [note] = await db
      .update(notes)
      .set({
        title,
        content,
        courseId: courseIdPatch !== undefined ? courseIdPatch : current.courseId,
        summary: summary.summary,
        keyPoints: summary.keyPoints,
        keywords: summary.keywords,
        topics,
        resources: recommendVideos(topics, summary.keywords.map((k) => k.term)),
        wordCount: summary.wordCount,
        readingMinutes: summary.readingMinutes,
        updatedAt: new Date(),
      })
      .where(eq(notes.id, id))
      .returning();

    return json({ note });
  });
}

export async function DELETE(_request: Request, ctx: Ctx) {
  return withUser(async (user) => {
    const id = parseId((await ctx.params).id);
    if (!id) return fail("Invalid note id.");
    const [deleted] = await db
      .delete(notes)
      .where(and(eq(notes.id, id), eq(notes.userId, user.id)))
      .returning({ id: notes.id });
    if (!deleted) return fail("Note not found.", 404);
    return json({ ok: true });
  });
}

export async function POST(_request: Request, ctx: Ctx) {
  // Regenerate summary + lesson links (and refresh the auto-generated test).
  return withUser(async (user) => {
    const id = parseId((await ctx.params).id);
    if (!id) return fail("Invalid note id.");
    const [current] = await db
      .select()
      .from(notes)
      .where(and(eq(notes.id, id), eq(notes.userId, user.id)))
      .limit(1);
    if (!current) return fail("Note not found.", 404);

    const summary = summarizeNote(current.content, 8);
    const topics = summary.topics.length ? summary.topics : [current.title];
    const [note] = await db
      .update(notes)
      .set({
        summary: summary.summary,
        keyPoints: summary.keyPoints,
        keywords: summary.keywords,
        topics,
        resources: recommendVideos(topics, summary.keywords.map((k) => k.term)),
        updatedAt: new Date(),
      })
      .where(eq(notes.id, id))
      .returning();

    const questions = generateQuiz(current.title, current.content, { count: 6, difficulty: "deep" });
    if (questions.length) {
      await db.insert(quizzes).values({
        userId: user.id,
        noteId: note.id,
        courseId: note.courseId,
        title: `${current.title} — deep recall test`,
        difficulty: "deep",
        questions,
      });
    }

    return json({ note });
  });
}
