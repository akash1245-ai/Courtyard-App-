import type { PoolClient } from "pg";

export interface AuditEntry {
  societyId: string;
  actorId: string;
  entity:
    | "visit"
    | "complaint"
    | "notice"
    | "user"
    | "society"
    | "block"
    | "flat"
    | "staff"
    | "session";
  entityId: string;
  action: string;
  requestId: string;
  now: Date;
}

/**
 * Append-only audit row. Never include free-text descriptions, mobile numbers,
 * passwords, session tokens or file content here.
 */
export async function writeAudit(client: PoolClient, entry: AuditEntry): Promise<void> {
  await client.query(
    `INSERT INTO audit (society_id, actor_id, entity, entity_id, action, request_id, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [
      entry.societyId,
      entry.actorId,
      entry.entity,
      entry.entityId,
      entry.action,
      entry.requestId,
      entry.now.toISOString(),
    ],
  );
}
