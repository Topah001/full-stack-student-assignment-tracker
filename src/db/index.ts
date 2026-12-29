import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

const databaseUrl = process.env.DATABASE_URL;

// `next build` imports this file but never queries, so only a running app needs the address.
if (!databaseUrl && process.env.NEXT_PHASE !== "phase-production-build") {
  throw new Error("DATABASE_URL is required");
}

const globalForDb = globalThis as typeof globalThis & {
  __arenaNextJsPostgresqlPool?: Pool;
};

function createPool(): Pool {
  const created = new Pool({
    connectionString: databaseUrl,
    // Small pool: the host has 512 MB of memory and half a vCPU.
    max: Number(process.env.DB_POOL_MAX ?? 5),
    // Neon closes idle connections, so drop ours before it does.
    idleTimeoutMillis: 10_000,
    // A stalled connection fails fast instead of hanging every request.
    connectionTimeoutMillis: 8_000,
    // Counted here, not sent to the server: Neon's pooled address refuses statement_timeout at connect.
    query_timeout: 15_000,
  });
  // Without a listener, an idle client dropped by the server is thrown and can crash the process.
  created.on("error", (error) => {
    console.error("[db] idle client error", error.message);
  });
  return created;
}

export const pool = globalForDb.__arenaNextJsPostgresqlPool ?? createPool();

if (process.env.NODE_ENV !== "production") {
  globalForDb.__arenaNextJsPostgresqlPool = pool;
}

export const db = drizzle(pool);
