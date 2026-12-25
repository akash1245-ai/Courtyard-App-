import { getDatabaseUrl, loadEnvFiles } from "./env";
import { migrateDatabase } from "./migrate";

async function main(): Promise<void> {
  loadEnvFiles();
  const { ran } = await migrateDatabase(getDatabaseUrl());
  if (ran === 0) {
    console.log("Applied 0 migrations. Database is up to date.");
  } else {
    console.log(`Applied ${ran} ${ran === 1 ? "migration" : "migrations"}.`);
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`Migration failed: ${message}`);
  process.exitCode = 1;
});
