import { AppError, badRequest } from "./errors";

export interface CursorPayload {
  v: 1;
  sort: string;
  value: string | number;
  id: string;
  q: string;
}

export interface DecodedCursor {
  value: string | number;
  id: string;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Opaque cursor: base64url JSON containing the last sort value, UUID and query
 * fingerprint. Any mismatch with the current filter set or scope is rejected.
 */
export function encodeCursor(payload: CursorPayload): string {
  return Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
}

export function decodeCursor(
  cursor: string,
  expected: { sort: string; queryHash: string },
): DecodedCursor {
  let parsed: unknown;
  try {
    const raw = Buffer.from(cursor, "base64url").toString("utf8");
    parsed = JSON.parse(raw);
  } catch {
    throw invalidCursor();
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw invalidCursor();
  const payload = parsed as Partial<CursorPayload>;
  if (payload.v !== 1 || typeof payload.sort !== "string" || typeof payload.id !== "string") {
    throw invalidCursor();
  }
  if (payload.sort !== expected.sort || payload.q !== expected.queryHash) throw invalidCursor();
  if (!UUID_RE.test(payload.id)) throw invalidCursor();
  if (typeof payload.value !== "string" && typeof payload.value !== "number") throw invalidCursor();
  if (typeof payload.value === "string" && payload.value.length > 200) throw invalidCursor();
  return { value: payload.value, id: payload.id };
}

function invalidCursor(): AppError {
  return new AppError(
    400,
    "INVALID_CURSOR",
    "This page link is no longer valid. Start again from the first page.",
  );
}

export function assertLimit(limit: number | undefined, fallback: number, max: number): number {
  if (limit === undefined) return fallback;
  if (!Number.isInteger(limit) || limit < 1 || limit > max) {
    throw badRequest(`limit must be between 1 and ${max}.`);
  }
  return limit;
}
