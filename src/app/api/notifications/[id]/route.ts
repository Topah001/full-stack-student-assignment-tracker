import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { notifications } from "@/db/schema";
import { readOptionalJsonObject } from "@/lib/request-body";
import { fail, json, parseId, withUser } from "@/lib/api";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, ctx: Ctx) {
  return withUser(async (user) => {
    const id = parseId((await ctx.params).id);
    if (!id) return fail("Invalid notification id.");
    const body = (await readOptionalJsonObject(request)) as { read?: boolean };
    const [row] = await db
      .update(notifications)
      .set({ read: body.read ?? true })
      .where(and(eq(notifications.id, id), eq(notifications.userId, user.id)))
      .returning();
    if (!row) return fail("Notification not found.", 404);
    return json({ notification: row });
  });
}

export async function DELETE(_request: Request, ctx: Ctx) {
  return withUser(async (user) => {
    const id = parseId((await ctx.params).id);
    if (!id) return fail("Invalid notification id.");
    await db.delete(notifications).where(and(eq(notifications.id, id), eq(notifications.userId, user.id)));
    return json({ ok: true });
  });
}
