import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { courses, notes } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { ResourcesLibrary, type LibraryItem } from "@/components/resources-library";

export const dynamic = "force-dynamic";
export const metadata = { title: "Lesson library · StudyForge" };

export default async function ResourcesPage() {
  const user = await getSessionUser();
  if (!user) return null;

  const rows = await db
    .select({ note: notes, courseCode: courses.code, courseColor: courses.color })
    .from(notes)
    .leftJoin(courses, eq(courses.id, notes.courseId))
    .where(eq(notes.userId, user.id))
    .orderBy(desc(notes.updatedAt));

  const items: LibraryItem[] = [];
  for (const row of rows) {
    for (const resource of row.note.resources ?? []) {
      items.push({
        url: resource.url,
        title: resource.title,
        channel: resource.channel,
        topic: resource.topic,
        kind: resource.kind,
        noteId: row.note.id,
        noteTitle: row.note.title,
        courseCode: row.courseCode,
        courseColor: row.courseColor,
      });
    }
  }

  const topics = [...new Set(items.map((item) => item.topic))].sort();

  return (
    <div className="space-y-5">
      <header>
        <h2 className="text-xl font-bold tracking-tight text-slate-900">Lesson library</h2>
        <p className="mt-1 text-sm text-slate-600">
          Every topic detected in your notes is matched to a YouTube explainer — curated channels first, then targeted
          searches, so you always have somewhere to go when a concept won&apos;t land.
        </p>
      </header>
      <ResourcesLibrary items={items} topics={topics} />
    </div>
  );
}
