import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { courses } from "@/db/schema";
import { fail, json, parseId, withUser, readBody } from "@/lib/api";
import { int, oneOf, text } from "@/lib/validation";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, ctx: Ctx) {
  return withUser(async (user) => {
    const id = parseId((await ctx.params).id);
    if (!id) return fail("Invalid course id.");
    const body = await readBody(request);
    for (const key of ["name", "code", "instructor"] as const) {
      if (body[key] !== undefined) body[key] = text(body[key], key, { max: key === "code" ? 20 : 120 });
    }
    if (body.color !== undefined) body.color = oneOf(body.color, ["indigo", "violet", "sky", "emerald", "amber", "rose"] as const, "indigo");
    if (body.credits !== undefined) body.credits = int(body.credits, "Credits", 0, 30, 3);

    const [course] = await db
      .update(courses)
      .set({
        name: body.name !== undefined ? String(body.name).trim() : undefined,
        code: body.code !== undefined ? String(body.code).trim() : undefined,
        instructor: body.instructor !== undefined ? String(body.instructor).trim() : undefined,
        color: body.color !== undefined ? String(body.color) : undefined,
        credits: body.credits !== undefined ? Number(body.credits) : undefined,
      })
      .where(and(eq(courses.id, id), eq(courses.userId, user.id)))
      .returning();
    if (!course) return fail("Course not found.", 404);
    return json({ course });
  });
}

export async function DELETE(_request: Request, ctx: Ctx) {
  return withUser(async (user) => {
    const id = parseId((await ctx.params).id);
    if (!id) return fail("Invalid course id.");
    const [deleted] = await db
      .delete(courses)
      .where(and(eq(courses.id, id), eq(courses.userId, user.id)))
      .returning({ id: courses.id });
    if (!deleted) return fail("Course not found.", 404);
    return json({ ok: true });
  });
}
