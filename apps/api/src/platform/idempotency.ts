import { IDEMPOTENCY_TTL_HOURS } from "@courtyard/contracts";
import type { PoolClient } from "pg";
import { conflict } from "./errors";

export interface BeginIdempotencyInput {
  client: PoolClient;
  userId: string;
  key: string;
  fingerprint: Buffer;
  now: Date;
}

export type BeginIdempotencyResult = { kind: "new" } | { kind: "replay"; resourceId: string };

interface RetryRow {
  fingerprint: Buffer;
  resource_id: string;
  expires_at: Date;
}

/**
 * Serialize concurrent retries for the same (user, key) and decide whether to
 * replay the existing resource or execute a new create. Must run inside the
 * same transaction that performs the create.
 */
export async function beginIdempotency(
  input: BeginIdempotencyInput,
): Promise<BeginIdempotencyResult> {
  const { client, userId, key, fingerprint, now } = input;
  await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [
    `idem:${userId}:${key}`,
  ]);
  const existing = await client.query<RetryRow>(
    "SELECT fingerprint, resource_id, expires_at FROM retries WHERE user_id = $1 AND key = $2",
    [userId, key],
  );
  const row = existing.rows[0];
  if (row) {
    const expiresAtMs = new Date(row.expires_at).getTime();
    if (expiresAtMs > now.getTime()) {
      const stored = Buffer.isBuffer(row.fingerprint)
        ? row.fingerprint
        : Buffer.from(row.fingerprint as unknown as Uint8Array);
      if (!stored.equals(fingerprint)) {
        throw conflict(
          "IDEMPOTENCY_CONFLICT",
          "This request key was already used with different details. Start a new submission instead.",
        );
      }
      return { kind: "replay", resourceId: row.resource_id };
    }
    await client.query("DELETE FROM retries WHERE user_id = $1 AND key = $2", [userId, key]);
  }
  return { kind: "new" };
}

/** Store the idempotency record atomically with the created resource. */
export async function saveIdempotency(input: {
  client: PoolClient;
  userId: string;
  key: string;
  fingerprint: Buffer;
  resourceId: string;
  now: Date;
}): Promise<void> {
  const expiresAt = new Date(input.now.getTime() + IDEMPOTENCY_TTL_HOURS * 60 * 60 * 1000);
  await input.client.query(
    `INSERT INTO retries (user_id, key, fingerprint, resource_id, expires_at)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (user_id, key) DO UPDATE
       SET fingerprint = EXCLUDED.fingerprint,
           resource_id = EXCLUDED.resource_id,
           expires_at = EXCLUDED.expires_at`,
    [input.userId, input.key, input.fingerprint, input.resourceId, expiresAt.toISOString()],
  );
}
