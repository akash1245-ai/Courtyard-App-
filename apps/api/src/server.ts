import { createApp } from "./app";
import { createLogger } from "./middleware/requestContext";
import { ManualClock, systemClock } from "./platform/clock";
import { loadConfig } from "./platform/config";
import { createPool } from "./platform/db";

async function main(): Promise<void> {
  const config = loadConfig();
  const logger = createLogger(config);
  const pool = createPool(config.databaseUrl);
  const clock = config.testClockEnabled ? new ManualClock(Date.now()) : systemClock;
  const app = createApp({ config, pool, clock, logger });

  const server = app.listen(config.port, () => {
    logger.info(
      { port: config.port, appOrigin: config.appOrigin, env: config.nodeEnv },
      "courtyard api listening",
    );
  });

  let shuttingDown = false;
  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ signal }, "shutting down");
    const force = setTimeout(() => {
      logger.error("forced shutdown after timeout");
      process.exit(1);
    }, 10_000);
    force.unref();
    server.close(() => {
      pool
        .end()
        .then(() => process.exit(0))
        .catch(() => process.exit(1));
    });
  };
  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

main().catch((error) => {
  // Config/startup failures should exit non-zero with a concise message.
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
