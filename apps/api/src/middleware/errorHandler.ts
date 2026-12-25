import { randomUUID } from "node:crypto";
import { ERROR_CODES } from "@courtyard/contracts";
import type { ErrorRequestHandler, RequestHandler } from "express";
import type { Logger } from "pino";
import { AppError, badRequest, notFound, toProblem } from "../platform/errors";

export function mapInfrastructureError(error: unknown): AppError | null {
  if (!error || typeof error !== "object") return null;
  const code = (error as { code?: unknown }).code;
  if (typeof code !== "string") return null;
  if (
    [
      "ECONNREFUSED",
      "ECONNRESET",
      "ETIMEDOUT",
      "57P01",
      "57P03",
      "08000",
      "08001",
      "08003",
      "08006",
      "3D000",
      "42P01",
    ].includes(code)
  ) {
    return new AppError(
      503,
      ERROR_CODES.SERVICE_UNAVAILABLE,
      "The service is temporarily unavailable. Please try again shortly.",
      { cause: error },
    );
  }
  if (code === "23505") {
    return new AppError(409, ERROR_CODES.DUPLICATE_RECORD, "That record already exists.");
  }
  if (code === "23503") {
    return new AppError(409, "INVALID_REFERENCE", "A related record no longer exists.");
  }
  if (code === "23514") {
    return new AppError(
      409,
      ERROR_CODES.INVALID_TRANSITION,
      "That change is not allowed in the current state.",
    );
  }
  if (code === "40001" || code === "40P01") {
    return new AppError(
      409,
      ERROR_CODES.VERSION_CONFLICT,
      "Another update happened at the same time. Refresh and try again.",
    );
  }
  return null;
}

export function createErrorHandler(logger: Logger): ErrorRequestHandler {
  return (error, req, res, next) => {
    if (res.headersSent) {
      next(error);
      return;
    }
    const requestId = req.requestId ?? randomUUID();
    let appError: AppError;
    if (error instanceof AppError) {
      appError = error;
    } else if (
      error &&
      typeof error === "object" &&
      (error as { type?: string }).type === "entity.too.large"
    ) {
      appError = new AppError(413, ERROR_CODES.PAYLOAD_TOO_LARGE, "The request body is too large.");
    } else if (
      error &&
      typeof error === "object" &&
      ((error as { type?: string }).type === "entity.parse.failed" ||
        (error instanceof SyntaxError && "body" in error))
    ) {
      appError = badRequest("Malformed JSON body.");
    } else if (
      error &&
      typeof error === "object" &&
      (error as { type?: string }).type === "request.aborted"
    ) {
      appError = badRequest("The request was interrupted.");
    } else {
      const mapped = mapInfrastructureError(error);
      appError =
        mapped ??
        new AppError(
          500,
          ERROR_CODES.INTERNAL_ERROR,
          "Something went wrong on our side. Please try again.",
        );
    }

    if (appError.status >= 500) {
      logger.error(
        {
          err: error,
          requestId,
          status: appError.status,
          code: appError.code,
          method: req.method,
          path: req.path,
        },
        "request failed",
      );
    }

    if (appError.headers) {
      for (const [key, value] of Object.entries(appError.headers)) {
        res.setHeader(key, value);
      }
    }
    res.status(appError.status).json(toProblem(appError, requestId));
  };
}

export function createNotFoundHandler(): RequestHandler {
  return (_req, _res, next) => {
    next(notFound());
  };
}
