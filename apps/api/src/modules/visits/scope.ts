import type { Role } from "@courtyard/contracts";
import type { PoolClient } from "pg";
import { systemClock } from "../../platform/clock";
import { queryOne } from "../../platform/db";
import { forbidden, notFound, unauthorized } from "../../platform/errors";
import type { AppDeps, AuthSession } from "../../types/auth";

export interface VisitActor {
  id: string;
  society_id: string;
  role: Role;
  flat_id: string | null;
  occupancy_start: string;
}

/** Take the normal-runtime time from PostgreSQL; keep an injected test clock deterministic. */
export async function visitNow(client: PoolClient, clock: AppDeps["clock"]): Promise<Date> {
  if (clock !== systemClock) return clock.now();
  const result = await client.query<{ now: Date }>("SELECT clock_timestamp() AS now");
  if (!result.rows[0]) throw new Error("Database clock returned no value");
  return result.rows[0].now;
}

/** Verify the current session and actor; writes hold both locks until commit. */
export async function visitContext(
  client: PoolClient,
  clock: AppDeps["clock"],
  auth: AuthSession,
  writeRole?: Role,
): Promise<{ actor: VisitActor; now: Date }> {
  if (writeRole) {
    await client.query("SELECT id FROM users WHERE id = $1 FOR SHARE", [auth.user.id]);
    await client.query(
      "SELECT token_hash FROM sessions WHERE token_hash = $1 AND user_id = $2 FOR SHARE",
      [auth.tokenHash, auth.user.id],
    );
  }
  const now = await visitNow(client, clock);
  const actor = await queryOne<VisitActor>(
    client,
    `SELECT u.id, u.society_id, u.role, u.flat_id, u.occupancy_start::text AS occupancy_start
       FROM users u JOIN sessions s ON s.user_id = u.id
      WHERE u.id = $1 AND u.society_id = $2 AND u.active
        AND s.token_hash = $3 AND s.expires_at > $4`,
    [auth.user.id, auth.user.societyId, auth.tokenHash, now],
  );
  if (!actor) throw unauthorized();
  if (writeRole && actor.role !== writeRole) throw forbidden();
  return { actor, now };
}

/** Identity changes and visit writes acquire the destination flat before visit rows. */
export async function lockVisitFlat(
  client: PoolClient,
  societyId: string,
  flatId: string,
): Promise<void> {
  const flat = await queryOne(
    client,
    "SELECT id FROM flats WHERE society_id = $1 AND id = $2 FOR UPDATE",
    [societyId, flatId],
  );
  if (!flat) throw notFound();
}

// Bind actor scope as the first three arguments of every visit read.
export const VISIT_SCOPE = `society_id = $1 AND
  ($2::uuid IS NULL OR (flat_id = $2 AND created_at >= $3::timestamptz))`;

/** Residents see only visits created during their current occupancy. */
export function visitScope(actor: VisitActor): [string, string | null, string | null] {
  if (actor.role === "resident" && !actor.flat_id) throw forbidden();
  return actor.role === "resident"
    ? [actor.society_id, actor.flat_id, actor.occupancy_start]
    : [actor.society_id, null, null];
}
