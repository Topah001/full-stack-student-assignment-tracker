/** Runs once when the server starts: brings the database tables up to date before any request. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NODE_ENV !== "production") return;
  const { runMigrations } = await import("@/db/migrate");
  await runMigrations();
}
