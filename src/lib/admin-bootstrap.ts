import { eq } from "drizzle-orm";
import { db } from "@/db";
import { notifications, users } from "@/db/schema";
import { hashPassword } from "@/lib/auth";
import { DEMO_ADMIN_EMAIL, DEMO_ADMIN_PASSWORD } from "@/lib/demo-credentials";

// Fallbacks for local development; set ADMIN_EMAIL / ADMIN_PASSWORD to override.
export const DEFAULT_ADMIN_EMAIL = DEMO_ADMIN_EMAIL;
const DEFAULT_ADMIN_PASSWORD = DEMO_ADMIN_PASSWORD;

/**
 * Creates the first admin account if none exists. Credentials come from ADMIN_EMAIL /
 * ADMIN_PASSWORD. In development a demo default is used and a warning is logged; in production no
 * admin is created until ADMIN_PASSWORD is set.
 *
 * It never promotes an existing account. If the admin email is already registered as a student,
 * auto-promoting it would hand admin rights to whoever signed up with that address first.
 *
 * Returns the new admin when one was created, otherwise null.
 */
export async function ensureAdminAccount(): Promise<{ id: string; email: string } | null> {
  const [existingAdmin] = await db.select({ id: users.id }).from(users).where(eq(users.role, "admin")).limit(1);
  if (existingAdmin) return null;

  // The demo password is public, so a live site gets an admin only once it has its own password.
  if (!process.env.ADMIN_PASSWORD && process.env.NODE_ENV === "production") {
    console.warn("[admin] ADMIN_PASSWORD is not set, so no admin account was created. Set it and restart.");
    return null;
  }

  const email = (process.env.ADMIN_EMAIL ?? DEFAULT_ADMIN_EMAIL).trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD ?? DEFAULT_ADMIN_PASSWORD;
  if (!process.env.ADMIN_PASSWORD) {
    console.warn("[admin] ADMIN_PASSWORD is not set, so the admin was created with the demo default password. Set ADMIN_PASSWORD before going live.");
  }

  const [taken] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  if (taken) {
    console.error(`[admin] No admin exists and ${email} belongs to a regular account. Refusing to auto-promote it; set ADMIN_EMAIL to an unused address.`);
    return null;
  }

  try {
    const [admin] = await db
      .insert(users)
      .values({
        email,
        name: "Platform Admin",
        passwordHash: hashPassword(password),
        role: "admin",
        institution: "Northgate University",
        program: "Academic Technology Office",
      })
      .returning({ id: users.id, email: users.email });

    await db
      .insert(notifications)
      .values({
        userId: admin.id,
        type: "info",
        title: "Admin portal ready",
        body: "Manage accounts, watch blocked attacks in the security monitor, and send announcements to every student.",
        href: "/admin",
        dedupeKey: `admin-welcome:${admin.id}`,
      })
      .onConflictDoNothing();

    console.log(`[admin] created admin account ${email}`);
    return admin;
  } catch (error) {
    // A concurrent request created it first (unique email). That's fine.
    console.warn("[admin] admin creation skipped", error instanceof Error ? error.message : error);
    return null;
  }
}
