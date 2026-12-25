import { getBoolEnv, getDatabaseUrl, getTestDatabaseUrl, loadEnvFiles } from "./env";
import { createDbPool } from "./pool";
import { resetDatabase } from "./testing";

async function main(): Promise<void> {
  loadEnvFiles();
  const args = new Set(process.argv.slice(2));
  if (process.env.NODE_ENV === "production") {
    throw new Error("Refusing to reset a database while NODE_ENV=production.");
  }
  if (!args.has("--yes")) {
    throw new Error("Refusing to reset without --yes. Usage: db:reset -- --yes [--test]");
  }
  const useTest = args.has("--test");
  let databaseUrl: string;
  if (useTest) {
    databaseUrl = getTestDatabaseUrl();
  } else {
    if (!getBoolEnv("DEMO_SEED", false)) {
      throw new Error(
        "Refusing to reset the application database unless DEMO_SEED=true (or pass --test).",
      );
    }
    databaseUrl = getDatabaseUrl();
  }
  const databaseName = new URL(databaseUrl).pathname.replace(/^\//, "");
  const pool = createDbPool(databaseUrl);
  try {
    await resetDatabase(pool);
    console.log(`Reset complete: truncated application tables in ${databaseName}.`);
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`Reset failed: ${message}`);
  process.exitCode = 1;
});
