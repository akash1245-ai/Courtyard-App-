import { ERROR_CODES } from "@courtyard/contracts";
import type { RequestHandler } from "express";
import { safeEqualString, sha256Buffer } from "../platform/crypto";
import { queryOne } from "../platform/db";
import { forbidden, rateLimited, unauthorized } from "../platform/errors";
import type { AppDeps, AuthSession, AuthUser } from "../types/auth";
import { readCookie } from "./context";

interface SessionRow {
  token_hash: Buffer;
  csrf: string;
  expires_at: Date;
  id: string;
  society_id: string;
  name: string;
  email: string;
  role: AuthUser["role"];
  flat_id: string | null;
  occupancy_start: Date;
  active: boolean;
  version: number;
}

const WRITE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/** Load the session from the `sid` cookie on every request. Never trusts client identity. */
export function createAuthenticate(deps: AppDeps): RequestHandler {
  return async (req, _res, next) => {
    try {
      const token = readCookie(req, "sid");
      if (!token) {
        next();
        return;
      }
      const tokenHash = sha256Buffer(token);
      const now = deps.clock.now();
      const row = await queryOne<SessionRow>(
        deps.pool,
        `SELECT s.token_hash, s.csrf, s.expires_at,
                u.id, u.society_id, u.name, u.email, u.role, u.flat_id,
                u.occupancy_start, u.active, u.version
           FROM sessions s
           JOIN users u ON u.id = s.user_id
          WHERE s.token_hash = $1
            AND s.expires_at > $2
            AND u.active = true`,
        [tokenHash, now.toISOString()],
      );
      if (row) {
        const session: AuthSession = {
          tokenHash: row.token_hash,
          csrf: row.csrf,
          expiresAt: new Date(row.expires_at),
          user: {
            id: row.id,
            societyId: row.society_id,
            name: row.name,
            email: row.email,
            role: row.role,
            flatId: row.flat_id,
            occupancyStart: new Date(row.occupancy_start),
            active: row.active,
            version: row.version,
          },
        };
        req.auth = session;
      }
      next();
    } catch (error) {
      next(error);
    }
  };
}

export function requireAuth(): RequestHandler {
  return (req, _res, next) => {
    if (!req.auth) throw unauthorized();
    next();
  };
}

export function requireRole(...roles: AuthUser["role"][]): RequestHandler {
  return (req, _res, next) => {
    const auth = req.auth;
    if (!auth) throw unauthorized();
    if (!roles.includes(auth.user.role)) throw forbidden();
    next();
  };
}

/** Origin verification for every write, including login. */
export function originCheck(deps: AppDeps): RequestHandler {
  return (req, _res, next) => {
    if (!WRITE_METHODS.has(req.method)) {
      next();
      return;
    }
    const origin = req.headers.origin;
    if (typeof origin !== "string" || origin !== deps.config.appOrigin) {
      throw forbidden(
        "This request did not come from the Courtyard app.",
        ERROR_CODES.ORIGIN_MISMATCH,
      );
    }
    next();
  };
}

/** Session-bound CSRF token required for every authenticated write. */
export function csrfProtection(): RequestHandler {
  return (req, _res, next) => {
    if (!WRITE_METHODS.has(req.method)) {
      next();
      return;
    }
    const auth = req.auth;
    if (!auth) throw unauthorized();
    const header = req.headers["x-csrf-token"];
    if (typeof header !== "string" || !safeEqualString(header, auth.csrf)) {
      throw forbidden(
        "Your form session expired. Refresh the page and try again.",
        ERROR_CODES.CSRF_INVALID,
      );
    }
    next();
  };
}

export function rateLimitMiddleware(
  _deps: AppDeps,
  limiter: { consume(key: string): { allowed: boolean; retryAfterSeconds: number } },
): RequestHandler {
  return (req, _res, next) => {
    const outcome = limiter.consume(req.ip ?? "unknown");
    if (!outcome.allowed) throw rateLimited(outcome.retryAfterSeconds);
    next();
  };
}

export { WRITE_METHODS };
