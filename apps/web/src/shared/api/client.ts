import type { components, paths } from "@courtyard/contracts";
import createClient from "openapi-fetch";

const BASE_URL = "/api/v1";

/** Event dispatched on any 401 (except login) so AuthProvider can clear session. */
export const UNAUTHORIZED_EVENT = "courtyard:unauthorized";

// ---------------------------------------------------------------------------
// CSRF token (module-level, never persisted to localStorage)
// ---------------------------------------------------------------------------

let csrfToken: string | null = null;

export function setCsrfToken(token: string | null): void {
  csrfToken = token;
}

export function getCsrfToken(): string | null {
  return csrfToken;
}

// ---------------------------------------------------------------------------
// ApiError
// ---------------------------------------------------------------------------

export type Problem = components["schemas"]["Problem"];
export type FieldError = components["schemas"]["Field"];

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly requestId: string;
  readonly fields: FieldError[];
  readonly retryAfterSeconds: number | null;

  constructor(options: {
    status: number;
    code: string;
    message: string;
    requestId?: string;
    fields?: FieldError[];
    retryAfterSeconds?: number | null;
  }) {
    super(options.message);
    this.name = "ApiError";
    this.status = options.status;
    this.code = options.code;
    this.requestId = options.requestId ?? "";
    this.fields = options.fields ?? [];
    this.retryAfterSeconds = options.retryAfterSeconds ?? null;
  }
}

/** Parse an unknown value (Response, Problem JSON, or Error) into an ApiError. */
export function toApiError(unknown: unknown, fallbackStatus = 500): ApiError {
  if (unknown instanceof ApiError) return unknown;

  // openapi-fetch error shape: { error: Problem, response: Response }
  if (
    typeof unknown === "object" &&
    unknown !== null &&
    "error" in unknown &&
    "response" in unknown
  ) {
    const { error, response } = unknown as { error: unknown; response: Response };
    return parseProblem(error, response.status, response.headers);
  }

  if (unknown instanceof Response) {
    return new ApiError({
      status: unknown.status,
      code: "HTTP_ERROR",
      message: unknown.statusText || "Request failed",
    });
  }

  if (unknown instanceof Error) {
    return new ApiError({
      status: fallbackStatus,
      code: "NETWORK_ERROR",
      message: unknown.message || "Network request failed",
    });
  }

  return new ApiError({
    status: fallbackStatus,
    code: "UNKNOWN_ERROR",
    message: "An unexpected error occurred",
  });
}

function parseProblem(body: unknown, status: number, headers?: Headers): ApiError {
  let code = "HTTP_ERROR";
  let message = "Request failed";
  let requestId = "";
  let fields: FieldError[] = [];

  if (typeof body === "object" && body !== null) {
    const p = body as Record<string, unknown>;
    if (typeof p.code === "string") code = p.code;
    if (typeof p.message === "string") message = p.message;
    if (typeof p.requestId === "string") requestId = p.requestId;
    if (Array.isArray(p.fields)) {
      fields = p.fields.filter(
        (f): f is FieldError =>
          typeof f === "object" &&
          f !== null &&
          typeof (f as Record<string, unknown>).path === "string" &&
          typeof (f as Record<string, unknown>).message === "string",
      );
    }
  }

  let retryAfterSeconds: number | null = null;
  const retryAfter = headers?.get("Retry-After");
  if (retryAfter) {
    const seconds = Number(retryAfter);
    if (!Number.isNaN(seconds)) retryAfterSeconds = seconds;
  }

  return new ApiError({ status, code, message, requestId, fields, retryAfterSeconds });
}

// ---------------------------------------------------------------------------
// Typed client (openapi-fetch)
// ---------------------------------------------------------------------------

export const api = createClient<paths>({
  baseUrl: BASE_URL,
  credentials: "same-origin",
  headers: {
    Accept: "application/json",
  },
});

// Register middleware: attach CSRF to non-GET, broadcast 401.
api.use({
  onRequest({ request }) {
    if (request.method !== "GET" && request.method !== "HEAD" && csrfToken) {
      request.headers.set("X-CSRF-Token", csrfToken);
    }
    return request;
  },
  onResponse({ request, response }) {
    const url = request.url;
    if (response.status === 401 && !url.includes("/login")) {
      window.dispatchEvent(new CustomEvent(UNAUTHORIZED_EVENT));
    }
    return response;
  },
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Unwrap an openapi-fetch result, throwing ApiError on failure.
 * Returns the parsed JSON body on success.
 */
export async function unwrap<T>(
  promise: Promise<{ data?: T; error?: unknown; response: Response }>,
): Promise<T> {
  const { data, error, response } = await promise;
  if (error !== undefined || !response.ok) {
    throw parseProblem(error, response.status, response.headers);
  }
  return data as T;
}

/**
 * Multipart upload with CSRF + Idempotency-Key headers.
 * Do NOT set Content-Type manually — the browser sets the boundary.
 */
export async function apiMultipart<T>(
  path: string,
  formData: FormData,
  options: { idempotencyKey?: string; method?: string } = {},
): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (csrfToken) headers["X-CSRF-Token"] = csrfToken;
  if (options.idempotencyKey) headers["Idempotency-Key"] = options.idempotencyKey;

  const response = await fetch(BASE_URL + path, {
    method: options.method ?? "POST",
    headers,
    body: formData,
    credentials: "same-origin",
  });

  if (response.status === 401 && !path.includes("/login")) {
    window.dispatchEvent(new CustomEvent(UNAUTHORIZED_EVENT));
  }

  if (!response.ok) {
    let body: unknown;
    try {
      body = await response.json();
    } catch {
      body = undefined;
    }
    throw parseProblem(body, response.status, response.headers);
  }

  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

/** Download a private file. Returns the blob + parsed filename. */
export async function downloadFile(fileId: string): Promise<{ blob: Blob; filename: string }> {
  const response = await fetch(BASE_URL + "/files/" + encodeURIComponent(fileId), {
    method: "GET",
    credentials: "same-origin",
    headers: { Accept: "application/octet-stream" },
  });

  if (response.status === 401) {
    window.dispatchEvent(new CustomEvent(UNAUTHORIZED_EVENT));
  }

  if (!response.ok) {
    let body: unknown;
    try {
      body = await response.json();
    } catch {
      body = undefined;
    }
    throw parseProblem(body, response.status, response.headers);
  }

  const blob = await response.blob();
  const disposition = response.headers.get("Content-Disposition") ?? "";
  const match = /filename\*?=(?:UTF-8''|")?([^";]+)/i.exec(disposition);
  const filename = match?.[1] ? decodeURIComponent(match[1]) : "download";

  return { blob, filename };
}

/** Trigger a browser download for a blob. */
export function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
