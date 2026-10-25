import { and, asc, eq, gt } from "drizzle-orm";
import { db } from "@/db";
import { reminders } from "@/db/schema";
import { json, ownedCourseId, readBody, withUser } from "@/lib/api";
import { syncReminderNotifications } from "@/lib/notifications";
import { oneOf, optionalDate, text, ValidationError } from "@/lib/validation";

export const dynamic = "force-dynamic";

const KINDS = ["custom", "lecture", "exam", "deadline", "event", "booking"] as const;

export async function GET() {
  return withUser(async (user) => {
    const rows = await db
      .select()
      .from(reminders)
      .where(and(eq(reminders.userId, user.id), gt(reminders.startsAt, new Date(Date.now() - 7 * 86_400_000))))
      .orderBy(asc(reminders.startsAt))
      .limit(300);
    return json({ reminders: rows });
  });
}

export async function POST(request: Request) {
  return withUser(async (user) => {
    const body = await readBody(request);
    const startsAt = optionalDate(body.startsAt, "Date");
    if (!startsAt) throw new ValidationError("Pick a date and time for the reminder.");
    const [row] = await db
      .insert(reminders)
      .values({
        userId: user.id,
        courseId: await ownedCourseId(user.id, body.courseId),
        kind: oneOf(body.kind, KINDS, "custom"),
        title: text(body.title, "Title", { required: true, min: 2, max: 120 }),
        details: text(body.details, "Details", { max: 500 }),
        location: text(body.location, "Location", { max: 120 }),
        startsAt,
      })
      .returning();
    await syncReminderNotifications(user.id);
    return json({ reminder: row }, 201);
  });
}
