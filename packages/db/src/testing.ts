import type { Pool } from "pg";
import { getTestDatabaseUrl, loadEnvFiles } from "./env";
import { migrateDatabase } from "./migrate";
import type { Queryable } from "./pool";
import { type SeedOptions, seedDatabase } from "./seed";

export { getTestDatabaseUrl } from "./env";

/** Data tables cleared by `resetDatabase`; `pgmigrations` and the schema are preserved. */
export const RESET_TABLES = [
  "audit",
  "retries",
  "receipts",
  "targets",
  "files",
  "notices",
  "updates",
  "complaints",
  "visits",
  "sessions",
  "users",
  "staff",
  "flats",
  "blocks",
  "societies",
] as const;

/** Truncate every application data table, reset identities, keep migrations intact. */
export async function resetDatabase(db: Queryable): Promise<void> {
  await db.query(`TRUNCATE TABLE ${RESET_TABLES.join(", ")} RESTART IDENTITY CASCADE`);
}

/** Apply migrations to the disposable test database. */
export async function migrateTestDatabase(): Promise<{ ran: number }> {
  loadEnvFiles();
  return migrateDatabase(getTestDatabaseUrl());
}

/** Seed the deterministic demo catalogue into the test database. */
export async function seedTestDatabase(
  pool: Pool,
  opts: SeedOptions = {},
): Promise<{ inserted: boolean; now: Date }> {
  loadEnvFiles();
  return seedDatabase(pool, opts);
}
