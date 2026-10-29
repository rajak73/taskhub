import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";
import { env } from "@/server/env";

export type Database = NodePgDatabase<typeof schema>;
/** A db handle or an open transaction — services accept either. */
export type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0] | Database;

// One pool per process, reused across hot reloads in development.
const globalForDb = globalThis as unknown as { __db?: Database };

function getDb(): Database {
  if (!globalForDb.__db) {
    const pool = new Pool({ connectionString: env().DATABASE_URL, max: 10 });
    globalForDb.__db = drizzle(pool, { schema });
  }
  return globalForDb.__db;
}

/**
 * Lazily connected database. Nothing connects (or reads env) at import time,
 * so `next build` works without a database.
 */
export const db: Database = new Proxy({} as Database, {
  get(_target, prop) {
    const real = getDb() as unknown as Record<string | symbol, unknown>;
    const value = real[prop];
    return typeof value === "function" ? (value as (...a: unknown[]) => unknown).bind(real) : value;
  },
});

export { schema };
