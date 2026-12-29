import { desc, eq, getTableColumns } from "drizzle-orm";
import { db } from "@/db";
import { courses, notes, quizzes } from "@/db/schema";
import { fail, json, ownedCourseId, readBody, withUser } from "@/lib/api";
import { text } from "@/lib/validation";
import { generateQuiz, recommendVideos, summarizeNote } from "@/lib/study-engine";
import { pushNotifications } from "@/lib/notifications";

export const dynamic = "force-dynamic";

/** Lists note summaries. Full text (up to 60,000 characters each) is fetched from /api/notes/[id]. */
export async function GET() {
  return withUser(async (user) => {
    const { content: _content, ...summaryColumns } = getTableColumns(notes);
    const rows = await db
      .select({ note: summaryColumns, courseName: courses.name, courseCode: courses.code, courseColor: courses.color })
      .from(notes)
      .leftJoin(courses, eq(courses.id, notes.courseId))
      .where(eq(notes.userId, user.id))
      .orderBy(desc(notes.createdAt))
      .limit(200);
    return json({
      notes: rows.map((r) => ({
        ...r.note,
        course: r.courseName ? { name: r.courseName, code: r.courseCode, color: r.courseColor } : null,
      })),
    });
  });
}

export async function POST(request: Request) {
  return withUser(async (user) => {
    const body = await readBody(request);
    const title = text(body.title, "Title", { required: true, min: 2, max: 160 });
    const content = text(body.content, "Note content", { required: true, max: 60_000 });
    if (content.length < 120) return fail("Paste at least a couple of paragraphs so the analyser has material.");
    const courseId = await ownedCourseId(user.id, body.courseId);

    const summary = summarizeNote(content);
    const topics = summary.topics.length ? summary.topics : [title];
    const resources = recommendVideos(topics, summary.keywords.map((k) => k.term));

    const [note] = await db
      .insert(notes)
      .values({
        userId: user.id,
        courseId,
        title,
        content,
        summary: summary.summary,
        keyPoints: summary.keyPoints,
        keywords: summary.keywords,
        topics,
        resources,
        wordCount: summary.wordCount,
        readingMinutes: summary.readingMinutes,
      })
      .returning();

    const makeQuiz = body.generateQuiz !== false;
    if (makeQuiz && summary.sentenceCount >= 3) {
      const questions = generateQuiz(title, content, { count: 6, difficulty: "mixed" });
      if (questions.length) {
        await db.insert(quizzes).values({
          userId: user.id,
          noteId: note.id,
          courseId: note.courseId,
          title: `${title} — auto test`,
          difficulty: "mixed",
          questions,
        });
      }
    }

    await pushNotifications([
      {
        userId: user.id,
        type: "note",
        title: `Summarised: ${title}`,
        body: `${summary.keyPoints.length} key points · ${summary.keywords.length} concepts · ${summary.readingMinutes} min read.`,
        href: `/dashboard/notes/${note.id}`,
        dedupeKey: `note:${note.id}:summary`,
      },
    ]);

    return json({ note }, 201);
  });
}
