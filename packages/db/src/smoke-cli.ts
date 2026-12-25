import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { getTestDatabaseUrl, loadEnvFiles } from "./env";

loadEnvFiles();
const scriptPath = resolve(import.meta.dirname, "../smoke.sql");
const result = spawnSync(
  "psql",
  [getTestDatabaseUrl(), "-v", "ON_ERROR_STOP=1", "-f", scriptPath],
  {
    stdio: "inherit",
  },
);
if (result.error) {
  console.error(`Smoke check failed to start psql: ${result.error.message}`);
  process.exit(1);
}
process.exit(result.status ?? 1);
