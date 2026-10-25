import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { fail, json, readBody } from "@/lib/api";
import { text, ValidationError } from "@/lib/validation";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return fail("Not signed in.", 401);
  return json({ user });
}

export async function PATCH(request: Request) {
  const user = await getSessionUser();
  if (!user) return fail("Not signed in.", 401);
  let body: { name?: string; institution?: string; program?: string };
  try {
    const raw = await readBody(request);
    body = {
      name: raw.name !== undefined ? text(raw.name, "Name", { min: 2, max: 80 }) : undefined,
      institution: raw.institution !== undefined ? text(raw.institution, "Institution", { max: 120 }) : undefined,
      program: raw.program !== undefined ? text(raw.program, "Programme", { max: 120 }) : undefined,
    };
  } catch (error) {
    return fail(error instanceof ValidationError ? error.message : "Invalid request.");
  }
  const [updated] = await db
    .update(users)
    .set({
      name: body.name?.trim() || user.name,
      institution: body.institution?.trim() ?? user.institution,
      program: body.program?.trim() ?? user.program,
    })
    .where(eq(users.id, user.id))
    .returning({ id: users.id, name: users.name, institution: users.institution, program: users.program });
  return json({ user: updated });
}
