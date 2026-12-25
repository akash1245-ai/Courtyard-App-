import type { Request } from "express";
import type { ZodType } from "zod";
import { badRequest, notFound, validationFailed, zodToFields } from "./errors";

export function parseInput<T>(schema: ZodType<T>, value: unknown, message?: string): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw validationFailed(zodToFields(result.error), message);
  }
  return result.data;
}

/** Parse a JSON object body against a strict Zod schema. */
export function parseBody<T>(req: Request, schema: ZodType<T>): T {
  const body: unknown = req.body;
  if (body === null || typeof body !== "object" || Array.isArray(body)) {
    throw badRequest("Expected a JSON object body.");
  }
  return parseInput(schema, body);
}

/** Parse an already-parsed object (for example multipart fields). */
export function parseRecord<T>(schema: ZodType<T>, value: unknown, message?: string): T {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw badRequest("Expected form fields.");
  }
  return parseInput(schema, value, message);
}

/** Parse query parameters. Rejects unknown keys and array-valued single parameters. */
export function parseQuery<T>(req: Request, schema: ZodType<T>): T {
  const raw = req.query as Record<string, unknown>;
  const record: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (Array.isArray(value)) {
      throw validationFailed([{ path: key, message: "Provide this parameter once." }]);
    }
    record[key] = value;
  }
  return parseInput(schema, record);
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Validate a path id; malformed or absent ids are treated as not found. */
export function parseUuidParam(req: Request, name = "id"): string {
  const value = req.params[name];
  if (typeof value !== "string" || !UUID_RE.test(value)) {
    throw notFound();
  }
  return value.toLowerCase();
}

/** Validate the Idempotency-Key header (required on the four create commands). */
export function parseIdempotencyKey(req: Request): string {
  const raw = req.headers["idempotency-key"];
  if (typeof raw !== "string" || !UUID_RE.test(raw.trim())) {
    throw badRequest("Idempotency-Key header must be a UUID.");
  }
  return raw.trim().toLowerCase();
}

export function isValidUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_RE.test(value);
}
