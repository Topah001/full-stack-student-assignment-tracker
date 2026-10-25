import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { courses } from "@/db/schema";
import { getSessionUser, type SafeUser } from "@/lib/auth";
import { isUuid, ValidationError } from "@/lib/validation";
import { trialStatus, type TrialInfo } from "@/lib/trial";

export function json(data: unknown, status = 200): Response {
  return Response.json(data as Record<string, unknown>, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export function fail(message: string, status = 400): Response {
  return Response.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
}

export type UserOptions = {
  /**
   * Let the call run even when the free trial has expired. Only for routes an expired account
   * still needs: reading its own status and restarting the demo trial.
   */
  allowTrialExpired?: boolean;
};

export async function withUser(
  handler: (user: SafeUser) => Promise<Response>,
  options: UserOptions = {},
): Promise<Response> {
  const user = await getSessionUser();
  if (!user) return fail("You must be signed in.", 401);
  try {
    const trial = trialStatus(user);
    if (trial.expired && !options.allowTrialExpired) {
      return Response.json(
        {
          error:
            trial.kind === "guest"
              ? "Your 3-day guest trial has ended. Register to start a 30-day free trial."
              : "Your 30-day free trial has ended.",
          trialExpired: true,
        },
        { status: 402 },
      );
    }
    return await handler(user);
  } catch (error) {
    if (error instanceof ValidationError) return fail(error.message, error.status);
    // Log the detail server-side only; never echo database/stack details to the client.
    console.error("[api]", error);
    return fail("Something went wrong on our side. Please try again.", 500);
  }
}

/** Parses a JSON object body; rejects arrays, primitives and invalid JSON. */
export async function readBody(request: Request): Promise<Record<string, unknown>> {
  let parsed: unknown;
  try {
    parsed = await request.json();
  } catch {
    throw new ValidationError("Invalid JSON body.");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new ValidationError("Request body must be a JSON object.");
  }
  return parsed as Record<string, unknown>;
}

export function parseId(value: string | undefined): string | null {
  return isUuid(value) ? value : null;
}

/**
 * Broken-access-control guard: a course id supplied by the client is only accepted if it
 * belongs to the signed-in user. Returns null for "no course", throws for foreign/invalid ids.
 */
export async function ownedCourseId(userId: string, value: unknown): Promise<string | null> {
  if (value === undefined || value === null || value === "") return null;
  if (!isUuid(value)) throw new ValidationError("Invalid course.");
  const [row] = await db
    .select({ id: courses.id })
    .from(courses)
    .where(and(eq(courses.id, value), eq(courses.userId, userId)))
    .limit(1);
  if (!row) throw new ValidationError("That course doesn't exist in your account.");
  return row.id;
}
