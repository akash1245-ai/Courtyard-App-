import type { Request, RequestHandler } from "express";
import { badRequest, unauthorized } from "../platform/errors";
import type { AuthSession } from "../types/auth";

declare global {
  namespace Express {
    interface Request {
      requestId: string;
      auth?: AuthSession;
    }
  }
}

/** Returns the authenticated session or throws 401 (defensive; routes run behind requireAuth). */
export function getAuth(req: Request): AuthSession {
  if (!req.auth) throw unauthorized();
  return req.auth;
}

/** Extract a bearer-like cookie value; returns null for missing/malformed cookies. */
export function readCookie(req: Request, name: string): string | null {
  const cookies = (req as Request & { cookies?: Record<string, unknown> }).cookies;
  if (!cookies) return null;
  const value = cookies[name];
  if (typeof value !== "string" || value.length === 0 || value.length > 512) return null;
  return value;
}

/** Parse a single path parameter; rejects array/missing values with 400. */
export function readParam(req: Request, name: string): string {
  const value = req.params[name];
  if (typeof value !== "string" || value.length === 0) {
    throw badRequest(`Missing path parameter: ${name}.`);
  }
  return value;
}

export type AsyncRequestHandler = (
  req: Request,
  res: Parameters<RequestHandler>[1],
  next: Parameters<RequestHandler>[2],
) => Promise<unknown>;
