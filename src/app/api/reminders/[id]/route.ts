import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { reminders } from "@/db/schema";
import { fail, json, parseId, readBody, withUser } from "@/lib/api";
import { optionalDate, text } from "@/lib/validation";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, ctx: Ctx) {
  return withUser(async (user) => {
    const id = parseId((await ctx.params).id);
    if (!id) return fail("Invalid reminder id.");
    const body = await readBody(request);

    const patch: Partial<typeof reminders.$inferInsert> = {};
    if (body.done !== undefined) patch.done = body.done === true;
    if (body.title !== undefined) patch.title = text(body.title, "Title", { required: true, min: 2, max: 120 });
    if (body.location !== undefined) patch.location = text(body.location, "Location", { max: 120 });
    if (body.details !== undefined) patch.details = text(body.details, "Details", { max: 500 });
    if (body.startsAt !== undefined) {
      const date = optionalDate(body.startsAt, "Date");
      if (date) patch.startsAt = date;
    }
    if (!Object.keys(patch).length) return fail("Nothing to update.");

    const [row] = await db
      .update(reminders)
      .set(patch)
      .where(and(eq(reminders.id, id), eq(reminders.userId, user.id)))
      .returning();
    if (!row) return fail("Reminder not found.", 404);
    return json({ reminder: row });
  });
}

export async function DELETE(_request: Request, ctx: Ctx) {
  return withUser(async (user) => {
    const id = parseId((await ctx.params).id);
    if (!id) return fail("Invalid reminder id.");
    const [row] = await db
      .delete(reminders)
      .where(and(eq(reminders.id, id), eq(reminders.userId, user.id)))
      .returning({ id: reminders.id });
    if (!row) return fail("Reminder not found.", 404);
    return json({ ok: true });
  });
}
