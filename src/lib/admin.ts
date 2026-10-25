import { notFound, redirect } from "next/navigation";
import { and, eq, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { adminAuditLogs, users } from "@/db/schema";
import { getSessionUser, type SafeUser } from "@/lib/auth";
import { fail, withUser } from "@/lib/api";
import { clientIpFromHeaders } from "@/lib/security-events";

/**
 * Page guard, called by the admin layout AND by every admin page. Layouts don't re-run on
 * client-side navigation, so a layout check alone wouldn't catch an admin whose access was
 * removed mid-session. Non-admins get a 404, so the portal doesn't reveal that it exists.
 */
export async function requireAdminPage(): Promise<SafeUser> {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (user.role !== "admin") notFound();
  return user;
}

/** API guard: 401 for anonymous callers, 404 for signed-in non-admins. */
export function withAdmin(
  request: Request,
  handler: (admin: SafeUser, ip: string) => Promise<Response>,
): Promise<Response> {
  return withUser(async (user) => {
    if (user.role !== "admin") return fail("Not found.", 404);
    return handler(user, clientIpFromHeaders(request.headers));
  });
}

export async function audit(
  admin: Pick<SafeUser, "id" | "email">,
  ip: string,
  action: string,
  target: { type?: string; id?: string; label?: string } = {},
  details: Record<string, unknown> = {},
): Promise<void> {
  await db.insert(adminAuditLogs).values({
    actorId: admin.id,
    actorEmail: admin.email,
    action,
    targetType: target.type ?? "",
    targetId: target.id ?? "",
    targetLabel: (target.label ?? "").slice(0, 200),
    details,
    ip,
  });
}

/** Active admins other than `excludeId`. Used to stop the last admin from being removed. */
export async function otherActiveAdmins(excludeId: string): Promise<number> {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(users)
    .where(and(eq(users.role, "admin"), eq(users.status, "active"), ne(users.id, excludeId)));
  return row?.n ?? 0;
}
