import type { CookieOptions, Request } from "express";
import type { PoolClient } from "pg";
import { getAuth } from "../../middleware/context";
import type { AppConfig } from "../../platform/config";
import { queryOne } from "../../platform/db";
import { forbidden, unauthorized } from "../../platform/errors";
import type { AppDeps, AuthSession, AuthUser } from "../../types/auth";

export interface UserRow {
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

export const userColumns =
  "id, society_id, name, email, role, flat_id, occupancy_start, active, version";

/** Convert a persisted user to the internal authorization shape. */
export function toAuthUser(row: UserRow): AuthUser {
  return {
    id: row.id,
    societyId: row.society_id,
    name: row.name,
    email: row.email,
    role: row.role,
    flatId: row.flat_id,
    occupancyStart: row.occupancy_start,
    active: row.active,
    version: row.version,
  };
}

/** Allowlist only the public fields from the contract. */
export function publicUser(user: AuthUser) {
  const { id, name, email, role, flatId, active, version } = user;
  return { id, name, email, role, ...(flatId ? { flatId } : {}), active, version };
}

/** Omit token hashes and internal user attributes from session responses. */
export function publicSession(session: AuthSession) {
  return {
    user: publicUser(session.user),
    csrf: session.csrf,
    expiresAt: session.expiresAt.toISOString(),
  };
}

/** Create matching attributes for setting and clearing the host-only cookie. */
export function sessionCookie(config: AppConfig): CookieOptions {
  return { httpOnly: true, secure: config.cookieSecure, sameSite: "lax", path: "/" };
}

/** Recheck actor and session inside the operation's transaction, always user before session. */
export async function currentSession(
  client: PoolClient,
  deps: AppDeps,
  req: Request,
  options: { role?: AuthUser["role"]; logout?: boolean } = {},
): Promise<AuthSession> {
  const { tokenHash, user } = getAuth(req);
  const current = await queryOne<UserRow>(
    client,
    `SELECT ${userColumns} FROM users
      WHERE society_id = $1 AND id = $2 AND active
      FOR SHARE`,
    [user.societyId, user.id],
  );
  if (!current) throw unauthorized();
  const session = await queryOne<{ csrf: string; expires_at: Date }>(
    client,
    `SELECT csrf, expires_at FROM sessions
      WHERE token_hash = $1 AND user_id = $2
      ${options.logout ? "FOR UPDATE" : "FOR SHARE"}`,
    [tokenHash, current.id],
  );
  if (!session || session.expires_at <= deps.clock.now()) throw unauthorized();
  if (options.role && current.role !== options.role) throw forbidden();
  return {
    tokenHash,
    csrf: session.csrf,
    expiresAt: session.expires_at,
    user: toAuthUser(current),
  };
}
