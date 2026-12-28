import path from "node:path";
import { sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { db } from "@/db";

/** Applies the files in `drizzle/`. A database set up earlier with `drizzle-kit push` is left alone. */
export async function runMigrations(): Promise<void> {
  try {
    const { rows } = await db.execute<{ pushed: boolean }>(
      sql`select to_regclass('public.users') is not null and to_regclass('drizzle.__drizzle_migrations') is null as pushed`,
    );
    if (rows[0]?.pushed) return;
    await migrate(db, { migrationsFolder: path.join(process.cwd(), "drizzle") });
    console.log("[db] tables are up to date");
  } catch (error) {
    console.error("[db] could not prepare the tables", error);
  }
}
