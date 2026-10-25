import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { notifications } from "@/db/schema";
import { json, readBody, withUser } from "@/lib/api";
import { oneOf, safeHref, text } from "@/lib/validation";
import { listNotifications, syncDeadlineNotifications } from "@/lib/notifications";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return withUser(async (user) => {
    const url = new URL(request.url);
    if (url.searchParams.get("sync") === "1") {
      await syncDeadlineNotifications(user.id);
    }
    const rows = await listNotifications(user.id);
    const unread = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(notifications)
      .where(and(eq(notifications.userId, user.id), eq(notifications.read, false)));
    return json({ notifications: rows, unread: unread[0]?.count ?? 0 });
  });
}

export async function POST(request: Request) {
  return withUser(async (user) => {
    const body = await readBody(request);
    const [row] = await db
      .insert(notifications)
      .values({
        userId: user.id,
        type: oneOf(body.type, ["info", "deadline", "progress", "note"] as const, "info"),
        title: text(body.title, "Title", { required: true, max: 160 }),
        body: text(body.body, "Body", { max: 500 }),
        href: safeHref(body.href),
        dedupeKey: `manual:${user.id}:${Date.now()}`,
      })
      .returning();
    return json({ notification: row }, 201);
  });
}
