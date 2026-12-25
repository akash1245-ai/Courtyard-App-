import { ERROR_CODES } from "@courtyard/contracts";
import type { Request } from "express";
import type { PoolClient } from "pg";
import type { z } from "zod";
import { queryMany, queryOne } from "../../platform/db";
import { conflict, notFound } from "../../platform/errors";
import type { AppDeps, AuthUser } from "../../types/auth";
import { type UserRow, userColumns } from "../identity/session";
import { auditChange } from "./transaction";
import type { addResidentBody, changeResidentBody } from "./validation";

async function lockFlats(client: PoolClient, societyId: string, ids: string[]): Promise<boolean> {
  const distinctIds = [...new Set(ids)];
  const flats = await queryMany<{ id: string }>(
    client,
    `SELECT id FROM flats WHERE society_id = $1 AND id = ANY($2::uuid[]) ORDER BY id FOR UPDATE`,
    [societyId, distinctIds],
  );
  return flats.length === distinctIds.length;
}

function staleResident() {
  return conflict(ERROR_CODES.VERSION_CONFLICT, "This resident changed. Refresh and try again.");
}

/** Insert the resident while holding the same flat lock used by gate mutations. */
export async function addResident(
  client: PoolClient,
  deps: AppDeps,
  req: Request,
  actor: AuthUser,
  input: z.infer<typeof addResidentBody>,
  passwordHash: string,
): Promise<UserRow> {
  if (!(await lockFlats(client, actor.societyId, [input.flatId]))) {
    throw notFound("We could not find that flat.");
  }
  const now = deps.clock.now();
  const row = await queryOne<UserRow>(
    client,
    `INSERT INTO users (society_id, name, email, password_hash, role, flat_id, occupancy_start)
     VALUES ($1, $2, $3, $4, 'resident', $5, $6) RETURNING ${userColumns}`,
    [actor.societyId, input.name, input.email, passwordHash, input.flatId, now],
  );
  if (!row) throw new Error("Resident insert returned no row.");
  await auditChange(client, req, actor, now, "user", row.id, "created");
  return row;
}

async function expireDepartedVisits(
  client: PoolClient,
  req: Request,
  actor: AuthUser,
  residentId: string,
  flatId: string,
  now: Date,
): Promise<void> {
  const otherOccupant = await queryOne<{ id: string }>(
    client,
    `SELECT id FROM users
      WHERE society_id = $1 AND flat_id = $2 AND role = 'resident' AND active AND id <> $3
      LIMIT 1`,
    [actor.societyId, flatId, residentId],
  );
  if (!otherOccupant) {
    const inside = await queryOne<{ id: string }>(
      client,
      "SELECT id FROM visits WHERE society_id = $1 AND flat_id = $2 AND status = 'inside' LIMIT 1",
      [actor.societyId, flatId],
    );
    if (inside) {
      throw conflict(
        ERROR_CODES.LAST_OCCUPANT_INSIDE,
        "This resident is the last occupant. Check out the visitor before making this change.",
      );
    }
  }

  const expired = await queryMany<{ id: string }>(
    client,
    `UPDATE visits SET status = 'expired', version = version + 1
      WHERE society_id = $1 AND flat_id = $2
        AND (
          (status = 'approved' AND (decided_by = $3 OR (source = 'invite' AND created_by = $3)))
          OR (status = 'pending' AND $4)
        )
      RETURNING id`,
    [actor.societyId, flatId, residentId, !otherOccupant],
  );
  for (const visit of expired) {
    await auditChange(client, req, actor, now, "visit", visit.id, "expired");
  }
}

/** Serialize membership changes against visits and recheck the discovered flat under lock. */
export async function changeResident(
  client: PoolClient,
  deps: AppDeps,
  req: Request,
  actor: AuthUser,
  residentId: string,
  input: z.infer<typeof changeResidentBody>,
): Promise<UserRow> {
  const params = [actor.societyId, residentId];
  const original = await queryOne<{ flat_id: string }>(
    client,
    "SELECT flat_id FROM users WHERE society_id = $1 AND id = $2 AND role = 'resident'",
    params,
  );
  if (!original) throw notFound();
  // Match the gate lock order: old/new flats in UUID order, then mutable rows.
  const validFlats = await lockFlats(client, actor.societyId, [original.flat_id, input.flatId]);
  const current = await queryOne<UserRow>(
    client,
    `SELECT ${userColumns} FROM users
      WHERE society_id = $1 AND id = $2 AND role = 'resident' FOR UPDATE`,
    params,
  );
  if (!current) throw notFound();
  if (current.flat_id !== original.flat_id || current.version !== input.version)
    throw staleResident();
  if (!validFlats) throw notFound("We could not find that flat.");

  const moved = current.flat_id !== input.flatId;
  const deactivated = current.active && !input.active;
  const reactivated = !current.active && input.active;
  const now = deps.clock.now();
  if (current.active && (moved || deactivated)) {
    await expireDepartedVisits(client, req, actor, residentId, original.flat_id, now);
  }
  if (moved || deactivated) {
    await client.query("DELETE FROM sessions WHERE user_id = $1", [residentId]);
  }
  const row = await queryOne<UserRow>(
    client,
    `UPDATE users
        SET name = $3, flat_id = $4, active = $5,
            occupancy_start = CASE WHEN $6 THEN $7 ELSE occupancy_start END,
            version = version + 1
      WHERE society_id = $1 AND id = $2 AND role = 'resident'
      RETURNING ${userColumns}`,
    [...params, input.name, input.flatId, input.active, moved || reactivated, now],
  );
  if (!row) throw new Error("Resident update returned no row.");
  await auditChange(
    client,
    req,
    actor,
    now,
    "user",
    residentId,
    deactivated ? "deactivated" : reactivated ? "reactivated" : moved ? "moved" : "updated",
  );
  return row;
}
