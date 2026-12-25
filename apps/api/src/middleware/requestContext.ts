import { randomUUID } from "node:crypto";
import type { RequestHandler } from "express";
import pino, { type Logger } from "pino";
import { pinoHttp } from "pino-http";
import type { AppConfig } from "../platform/config";

export function createLogger(config: Pick<AppConfig, "logLevel" | "nodeEnv">): Logger {
  return pino({
    level: config.logLevel,
    base: { service: "courtyard-api", env: config.nodeEnv },
    redact: {
      paths: [
        "req.headers.cookie",
        "req.headers.authorization",
        "req.headers['x-csrf-token']",
        "res.headers['set-cookie']",
      ],
      censor: "[redacted]",
    },
  }) as unknown as Logger;
}

/**
 * Request IDs + structured HTTP logging. URLs are logged without query strings
 * so search terms and personal data never reach logs.
 */
export function createRequestContext(serviceLogger: Logger): RequestHandler {
  const httpLogger = pinoHttp({
    logger: serviceLogger,
    quietReqLogger: true,
    genReqId(req, res) {
      const id = randomUUID();
      (req as unknown as { requestId: string }).requestId = id;
      res.setHeader("X-Request-Id", id);
      return id;
    },
    customProps(req) {
      const requestId = (req as unknown as { requestId?: string }).requestId;
      return { requestId };
    },
    customLogLevel(_req, res, err) {
      if (err || res.statusCode >= 500) return "error";
      if (res.statusCode >= 400) return "warn";
      return "info";
    },
    serializers: {
      req(req: { id?: unknown; method?: string; url?: string }) {
        return {
          id: req.id,
          method: req.method,
          path: typeof req.url === "string" ? req.url.split("?")[0] : undefined,
        };
      },
      res(res: { statusCode?: number }) {
        return { statusCode: res.statusCode };
      },
    },
    autoLogging: {
      ignore: (req) => {
        const url = (req as { url?: string }).url ?? "";
        return url.startsWith("/health/");
      },
    },
  });

  return (req, res, next) => {
    // pino-http invokes genReqId and sets req.requestId + response header.
    (httpLogger as unknown as RequestHandler)(req, res, (error?: unknown) => {
      if (error) {
        next(error);
        return;
      }
      if (!req.requestId) {
        const id = randomUUID();
        req.requestId = id;
        res.setHeader("X-Request-Id", id);
      }
      next();
    });
  };
}
