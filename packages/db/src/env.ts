import { existsSync } from "node:fs";
import { resolve } from "node:path";

/** Blueprint default connection string (port 5432). Local `.env` may override the port. */
export const DEFAULT_DATABASE_URL = "postgres://courtyard:courtyard@localhost:5432/courtyard";

let envLoaded = false;

/**
 * Load the repository root `.env` once. Existing `process.env` values always win.
 * Looks in cwd, parents, and the repo root relative to this module.
 */
export function loadEnvFiles(): void {
  if (envLoaded) return;
  envLoaded = true;
  const candidates = [
    process.env.ENV_FILE,
    resolve(process.cwd(), ".env"),
    resolve(process.cwd(), "../.env"),
    resolve(process.cwd(), "../../.env"),
    resolve(import.meta.dirname, "../../../.env"),
  ].filter((value): value is string => Boolean(value));
  for (const candidate of candidates) {
    if (!existsSync(candidate)) continue;
    try {
      process.loadEnvFile(candidate);
    } catch {
      // Ignore unreadable or malformed env files; defaults still apply.
    }
    break;
  }
}

function readEnv(name: string): string | undefined {
  const value = process.env[name];
  if (value === undefined || value.trim() === "") return undefined;
  return value.trim();
}

/** Primary application database URL (`DATABASE_URL`, blueprint default otherwise). */
export function getDatabaseUrl(): string {
  loadEnvFiles();
  return readEnv("DATABASE_URL") ?? DEFAULT_DATABASE_URL;
}

/** Disposable test database URL (`TEST_DATABASE_URL`, derived `courtyard_test` otherwise). */
export function getTestDatabaseUrl(): string {
  loadEnvFiles();
  const explicit = readEnv("TEST_DATABASE_URL");
  if (explicit !== undefined) return explicit;
  const url = new URL(getDatabaseUrl());
  url.pathname = "/courtyard_test";
  return url.toString();
}

/** Parse a boolean environment variable. Unset values use `fallback`; unknown values throw. */
export function getBoolEnv(name: string, fallback = false): boolean {
  loadEnvFiles();
  const raw = readEnv(name);
  if (raw === undefined) return fallback;
  const normalized = raw.toLowerCase();
  if (["true", "1", "yes", "on"].includes(normalized)) return true;
  if (["false", "0", "no", "off"].includes(normalized)) return false;
  throw new Error(`Invalid boolean for ${name}: ${raw}`);
}
