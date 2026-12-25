import { resolve } from "node:path";
import { runner } from "node-pg-migrate";

const MIGRATIONS_DIR = resolve(import.meta.dirname, "../migrations");

const silentLogger = {
  debug: () => {},
  info: () => {},
  warn: () => {},
  error: () => {},
};

/**
 * Apply pending SQL migrations from `packages/db/migrations` using node-pg-migrate.
 * Idempotent: an up-to-date database returns `{ ran: 0 }` without error.
 */
export async function migrateDatabase(databaseUrl: string): Promise<{ ran: number }> {
  const applied = await runner({
    databaseUrl,
    dir: MIGRATIONS_DIR,
    migrationsTable: "pgmigrations",
    direction: "up",
    checkOrder: true,
    singleTransaction: true,
    advisoryLockMode: "wait",
    migrationLoaderStrategies: [{ extensions: [".sql"], loader: "sql" }],
    logger: silentLogger,
  });
  return { ran: applied.length };
}
