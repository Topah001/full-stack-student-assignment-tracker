import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { notifications } from "@/db/schema";
import { json, withUser } from "@/lib/api";

export async function POST() {
  return withUser(async (user) => {
    await db
      .update(notifications)
      .set({ read: true })
      .where(and(eq(notifications.userId, user.id), eq(notifications.read, false)));
    return json({ ok: true });
  });
}
