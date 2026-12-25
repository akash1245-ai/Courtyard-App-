import { createLogger } from "../middleware/requestContext";
import { systemClock } from "../platform/clock";
import { loadConfig } from "../platform/config";
import { createPool } from "../platform/db";
import { runJobCycle } from "./tasks";

async function main(): Promise<void> {
  const config = loadConfig();
  const logger = createLogger(config);
  const pool = createPool(config.databaseUrl, { max: 2, application_name: "courtyard-jobs" });
  const once = process.argv.includes("--once") || process.env.JOB_ONCE === "true";
  let stopped = false;
  let wake: (() => void) | null = null;

  const stop = () => {
    stopped = true;
    wake?.();
  };
  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);

  try {
    do {
      try {
        const report = await runJobCycle({
          pool,
          clock: systemClock,
          config,
          logger,
        });
        if (once) {
          logger.info({ ...report }, "job cycle finished");
        }
      } catch (error) {
        logger.error({ err: error }, "job cycle failed; retrying next interval");
        if (once) process.exitCode = 1;
      }
      if (once || stopped) break;
      const intervalMs = config.jobIntervalSeconds * 1000;
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, intervalMs);
        wake = () => {
          clearTimeout(timer);
          resolve();
        };
      });
      wake = null;
    } while (!stopped);
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
