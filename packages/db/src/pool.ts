import { Pool, type PoolClient, type PoolConfig } from "pg";

/** Minimal query surface shared by a `pg.Pool` and a checked-out `PoolClient`. */
export type Queryable = Pick<Pool, "query"> | Pick<PoolClient, "query">;

/** Create a bounded PostgreSQL pool (10 connections by default, per architecture). */
export function createDbPool(databaseUrl: string, options: Partial<PoolConfig> = {}): Pool {
  const pool = new Pool({
    connectionString: databaseUrl,
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
    application_name: "courtyard-db",
    ...options,
  });
  pool.on("error", () => {
    // Idle client errors surface through query failures; never crash the process here.
  });
  return pool;
}
