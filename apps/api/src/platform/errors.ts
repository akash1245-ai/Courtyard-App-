import { ERROR_CODES, type ErrorCode } from "@courtyard/contracts";
import type { ZodError } from "zod";

export interface FieldError {
  path: string;
  message: string;
}

export interface ProblemBody {
  code: string;
  message: string;
  requestId: string;
  fields?: FieldError[];
}

export class AppError extends Error {
  readonly status: number;
  readonly code: ErrorCode | string;
  readonly fields?: FieldError[];
  readonly headers?: Record<string, string>;
  readonly expose: boolean;

  constructor(
    status: number,
    code: ErrorCode | string,
    message: string,
    options: { fields?: FieldError[]; headers?: Record<string, string>; cause?: unknown } = {},
  ) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause });
    this.name = "AppError";
    this.status = status;
    this.code = code;
    this.fields = options.fields;
    this.headers = options.headers;
    this.expose = status < 500;
  }
}

export function badRequest(
  message = "Malformed request.",
  code: string = ERROR_CODES.BAD_REQUEST,
): AppError {
  return new AppError(400, code, message);
}

export function unauthorized(code: string = ERROR_CODES.AUTH_REQUIRED): AppError {
  return new AppError(401, code, "Sign in to continue.");
}

export function forbidden(
  message = "You do not have access to this action.",
  code: string = ERROR_CODES.FORBIDDEN,
): AppError {
  return new AppError(403, code, message);
}

export function notFound(message = "We could not find that record."): AppError {
  return new AppError(404, ERROR_CODES.NOT_FOUND, message);
}

export function conflict(code: string, message: string): AppError {
  return new AppError(409, code, message);
}

export function payloadTooLarge(message = "The request is too large."): AppError {
  return new AppError(413, ERROR_CODES.PAYLOAD_TOO_LARGE, message);
}

export function fileTooLarge(message = "Each file must be 5 MiB or smaller."): AppError {
  return new AppError(413, ERROR_CODES.FILE_TOO_LARGE, message);
}

export function unsupportedMedia(message = "Unsupported media type."): AppError {
  return new AppError(415, ERROR_CODES.UNSUPPORTED_MEDIA_TYPE, message);
}

export function validationFailed(
  fields: FieldError[],
  message = "Please correct the highlighted fields.",
): AppError {
  return new AppError(422, ERROR_CODES.VALIDATION_FAILED, message, { fields });
}

export function rateLimited(retryAfterSeconds: number): AppError {
  return new AppError(
    429,
    ERROR_CODES.RATE_LIMITED,
    "Too many requests. Please wait and try again.",
    {
      headers: { "Retry-After": String(Math.max(1, retryAfterSeconds)) },
    },
  );
}

export function zodToFields(error: ZodError): FieldError[] {
  return error.issues.map((issue) => ({
    path: issue.path.map((part) => String(part)).join(".") || "_root",
    message: issue.message,
  }));
}

export function toProblem(error: AppError, requestId: string): ProblemBody {
  const body: ProblemBody = {
    code: error.code,
    message: error.message,
    requestId,
  };
  if (error.fields && error.fields.length > 0) body.fields = error.fields;
  return body;
}
