import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { emails } from "@/db/schema";
import { fail, json, parseId, readBody, withUser } from "@/lib/api";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, ctx: Ctx) {
  return withUser(async (user) => {
    const id = parseId((await ctx.params).id);
    if (!id) return fail("Invalid email id.");
    const body = await readBody(request);
    const [row] = await db
      .update(emails)
      .set({ archived: body.archived === true })
      .where(and(eq(emails.id, id), eq(emails.userId, user.id)))
      .returning();
    if (!row) return fail("Email not found.", 404);
    return json({ email: row });
  });
}

export async function DELETE(_request: Request, ctx: Ctx) {
  return withUser(async (user) => {
    const id = parseId((await ctx.params).id);
    if (!id) return fail("Invalid email id.");
    const [row] = await db
      .delete(emails)
      .where(and(eq(emails.id, id), eq(emails.userId, user.id)))
      .returning({ id: emails.id });
    if (!row) return fail("Email not found.", 404);
    return json({ ok: true });
  });
}
