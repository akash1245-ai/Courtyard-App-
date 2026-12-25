import type { Request } from "express";
import type { PoolClient } from "pg";
import { type AuditEntry, writeAudit } from "../../platform/audit";
import { withTransaction } from "../../platform/db";
import type { AppDeps, AuthUser } from "../../types/auth";
import { currentSession } from "../identity/session";

/** Resolve the actor again under transaction before reading or writing scoped records. */
export function withActor<T>(
  deps: AppDeps,
  req: Request,
  work: (client: PoolClient, actor: AuthUser) => Promise<T>,
  role?: AuthUser["role"],
): Promise<T> {
  return withTransaction(deps.pool, async (client) => {
    const { user } = await currentSession(client, deps, req, { role });
    return work(client, user);
  });
}

/** Append domain audit without forwarding body fields or session data. */
export function auditChange(
  client: PoolClient,
  req: Request,
  actor: AuthUser,
  now: Date,
  entity: AuditEntry["entity"],
  entityId: string,
  action: string,
): Promise<void> {
  return writeAudit(client, {
    societyId: actor.societyId,
    actorId: actor.id,
    entity,
    entityId,
    action,
    requestId: req.requestId,
    now,
  });
}
