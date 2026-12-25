import cookieParser from "cookie-parser";
import express, { type Express } from "express";
import helmet from "helmet";
import type { Pool } from "pg";
import type { Logger } from "pino";
import { createHealthRouter } from "./health";
import {
  createAuthenticate,
  csrfProtection,
  originCheck,
  requireAuth,
  WRITE_METHODS,
} from "./middleware/auth";
import { createErrorHandler, createNotFoundHandler } from "./middleware/errorHandler";
import { createLogger, createRequestContext } from "./middleware/requestContext";
import { createTestClockRouter } from "./middleware/testClock";
import { createComplaintsRouter } from "./modules/complaints/router";
import { createFilesRouter } from "./modules/files/router";
import { createIdentitiesRouter } from "./modules/identity/protectedRouter";
import { createPublicIdentityRouter } from "./modules/identity/router";
import { createNoticesRouter } from "./modules/notices/router";
import { createSocietyRouter } from "./modules/society/router";
import { createVisitsRouter } from "./modules/visits/router";
import { type Clock, ManualClock, systemClock } from "./platform/clock";
import { type AppConfig, loadConfig } from "./platform/config";
import { createPool } from "./platform/db";
import { rateLimited } from "./platform/errors";
import { createFixedWindowLimiter } from "./platform/rateLimit";
import type { AppDeps } from "./types/auth";

export interface CreateAppOptions {
  config?: Partial<AppConfig>;
  pool?: Pool;
  clock?: Clock;
  logger?: Logger;
}

/**
 * Build the fully wired Express application. Tests inject a pool and a
 * ManualClock; production uses `loadConfig()` and systemClock.
 */
export function createApp(options: CreateAppOptions = {}): Express {
  const config = loadConfig(options.config);
  const pool = options.pool ?? createPool(config.databaseUrl);
  const clock =
    options.clock ?? (config.testClockEnabled ? new ManualClock(Date.now()) : systemClock);
  const logger = options.logger ?? createLogger(config);
  const deps: AppDeps = { config, pool, clock, logger };

  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", false);

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'none'"],
          frameAncestors: ["'none'"],
          baseUri: ["'none'"],
          formAction: ["'none'"],
        },
      },
      crossOriginResourcePolicy: { policy: "same-origin" },
      referrerPolicy: { policy: "no-referrer" },
      hsts:
        config.nodeEnv === "production" && config.appOrigin.startsWith("https://")
          ? { maxAge: 31_536_000, includeSubDomains: true }
          : false,
    }),
  );
  app.use(createRequestContext(logger));
  app.use(cookieParser());

  // No caching of any API or health response.
  app.use((_req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Pragma", "no-cache");
    next();
  });

  app.use(
    express.json({
      limit: config.jsonLimitBytes,
      strict: true,
      type: ["application/json", "application/*+json"],
    }),
  );

  app.use(createHealthRouter(deps));

  // Test-only controlled clock (never mounted in production).
  if (config.testClockEnabled && config.nodeEnv !== "production") {
    app.use("/api/v1/__test__/clock", createTestClockRouter(deps));
  }

  // All state-changing requests (including login) must come from the app origin.
  app.use(originCheck(deps));

  // Generous in-memory per-IP rate limits (shared-state/edge policy at scale).
  const readLimiter = createFixedWindowLimiter(60_000, config.rateLimitPerMinute);
  const writeLimiter = createFixedWindowLimiter(60_000, config.writeRateLimitPerMinute);
  app.use((req, _res, next) => {
    const limiter = WRITE_METHODS.has(req.method) ? writeLimiter : readLimiter;
    const outcome = limiter.consume(req.ip ?? "unknown");
    if (!outcome.allowed) {
      next(rateLimited(outcome.retryAfterSeconds));
      return;
    }
    next();
  });

  // Public routes: POST /api/v1/login.
  app.use("/api/v1", createPublicIdentityRouter(deps));

  // Everything else under /api/v1 requires an active session + CSRF on writes.
  app.use("/api/v1", createAuthenticate(deps));
  app.use("/api/v1", requireAuth());
  app.use("/api/v1", csrfProtection());

  app.use("/api/v1", createIdentitiesRouter(deps));
  app.use("/api/v1", createSocietyRouter(deps));
  app.use("/api/v1", createVisitsRouter(deps));
  app.use("/api/v1", createComplaintsRouter(deps));
  app.use("/api/v1", createNoticesRouter(deps));
  app.use("/api/v1", createFilesRouter(deps));

  app.use(createNotFoundHandler());
  app.use(createErrorHandler(logger));

  app.locals.deps = deps;
  app.locals.ownPool = !options.pool;
  return app;
}
