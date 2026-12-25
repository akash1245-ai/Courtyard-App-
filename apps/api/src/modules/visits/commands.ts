import {
  type components,
  ERROR_CODES,
  VISIT_INVITE_VALID_HOURS,
  VISIT_MAX_DAYS_AHEAD,
  VISIT_WALKIN_PENDING_MINUTES,
  VISIT_WINDOW_MINUTES_BEFORE,
  type VisitState,
} from "@courtyard/contracts";
import type { PoolClient } from "pg";
import { writeAudit } from "../../platform/audit";
import { requestFingerprint } from "../../platform/crypto";
import { queryOne, withTransaction } from "../../platform/db";
import { conflict, forbidden, notFound, validationFailed } from "../../platform/errors";
import { beginIdempotency, saveIdempotency } from "../../platform/idempotency";
import type { AppDeps, AuthSession } from "../../types/auth";
import type { NewVisit } from "./inputs";
import { findVisit, visitResponse } from "./queries";
import { lockVisitFlat, type VisitActor, visitContext } from "./scope";

type Visit = components["schemas"]["Visit"];
type WriteRequest = { auth: AuthSession; requestId: string };
const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

/** Append the successful transition or creation to the audit log before commit. */
async function auditVisit(
  client: PoolClient,
  actor: VisitActor,
  id: string,
  action: string,
  requestId: string,
  now: Date,
): Promise<void> {
  await writeAudit(client, {
    societyId: actor.society_id,
    actorId: actor.id,
    entity: "visit",
    entityId: id,
    action,
    requestId,
    now,
  });
}

/** Persist an invitation or walk-in exactly once per active retry key. */
export async function createVisit(
  deps: AppDeps,
  { auth, requestId }: WriteRequest,
  key: string,
  input: NewVisit,
): Promise<Visit> {
  const invite = input.source === "invite";
  const flatId = input.source === "invite" ? auth.user.flatId : input.body.flatId;
  if (!flatId) throw forbidden();
  return withTransaction(deps.pool, async (client) => {
    // Wait on the shared retry lock before taking row locks or sampling the clock.
    // beginIdempotency reacquires the same transaction-level lock.
    await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [
      `idem:${auth.user.id}:${key}`,
    ]);
    await lockVisitFlat(client, auth.user.societyId, flatId);
    const { actor, now } = await visitContext(
      client,
      deps.clock,
      auth,
      invite ? "resident" : "security",
    );
    if (invite && actor.flat_id !== flatId) throw notFound();

    const fingerprint = requestFingerprint(`visit.${input.source}`, input.body);
    const retry = { client, userId: actor.id, key, fingerprint, now };
    const existing = await beginIdempotency(retry);
    if (existing.kind === "replay") {
      return visitResponse(await findVisit(client, actor, now, existing.resourceId));
    }

    if (!invite) {
      const occupant = await queryOne(
        client,
        `SELECT id FROM users
          WHERE society_id = $1 AND flat_id = $2 AND active AND role = 'resident'
          LIMIT 1`,
        [actor.society_id, flatId],
      );
      if (!occupant) {
        throw conflict(
          ERROR_CODES.FLAT_UNOCCUPIED,
          "No active resident can approve visits for this flat.",
        );
      }
    }

    const expected = input.source === "invite" ? input.body.expectedAt : now;
    if (
      invite &&
      (expected < now || expected.getTime() > now.getTime() + VISIT_MAX_DAYS_AHEAD * DAY_MS)
    ) {
      throw validationFailed([
        {
          path: "expectedAt",
          message: `Choose a time between now and ${VISIT_MAX_DAYS_AHEAD} days from now.`,
        },
      ]);
    }
    const expires = new Date(
      expected.getTime() +
        (invite ? VISIT_INVITE_VALID_HOURS * HOUR_MS : VISIT_WALKIN_PENDING_MINUTES * MINUTE_MS),
    );
    const created = await queryOne<{ id: string }>(
      client,
      `INSERT INTO visits (
         society_id, flat_id, created_by, visitor_name, mobile, purpose, source, status,
         created_at, expected_at, expires_at, decided_by, decided_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
       RETURNING id`,
      [
        actor.society_id,
        flatId,
        actor.id,
        input.body.visitorName,
        input.body.mobile,
        input.body.purpose,
        input.source,
        invite ? "approved" : "pending",
        now,
        expected,
        expires,
        invite ? actor.id : null,
        invite ? now : null,
      ],
    );
    if (!created) throw new Error("Creating a visit returned no ID");
    await saveIdempotency({ ...retry, resourceId: created.id });
    await auditVisit(client, actor, created.id, input.source, requestId, now);
    return visitResponse(await findVisit(client, actor, now, created.id));
  });
}

const TRANSITIONS = {
  approve: { role: "resident", from: "pending", to: "approved" },
  reject: { role: "resident", from: "pending", to: "rejected" },
  enter: { role: "security", from: "approved", to: "inside" },
  exit: { role: "security", from: "inside", to: "exited" },
} as const;

export const visitActions = ["approve", "reject", "enter", "exit"] as const;
export type VisitAction = (typeof visitActions)[number];

/** Complete a versioned visit action under the identity-compatible lock order. */
export async function transitionVisit(
  deps: AppDeps,
  { auth, requestId }: WriteRequest,
  id: string,
  version: number,
  action: VisitAction,
): Promise<Visit> {
  const transition = TRANSITIONS[action];
  return withTransaction(deps.pool, async (client) => {
    const location = await queryOne<{ flat_id: string }>(
      client,
      `SELECT flat_id FROM visits WHERE id = $1 AND society_id = $2
        AND ($3::uuid IS NULL OR flat_id = $3)`,
      [id, auth.user.societyId, transition.role === "resident" ? auth.user.flatId : null],
    );
    if (!location) throw notFound();
    await lockVisitFlat(client, auth.user.societyId, location.flat_id);
    const locked = await queryOne(
      client,
      "SELECT id FROM visits WHERE id = $1 AND society_id = $2 AND flat_id = $3 FOR UPDATE",
      [id, auth.user.societyId, location.flat_id],
    );
    if (!locked) throw notFound();
    const { actor, now } = await visitContext(client, deps.clock, auth, transition.role);
    const visit = await findVisit(client, actor, now, id);
    if (visit.version !== version) {
      throw conflict(
        ERROR_CODES.VERSION_CONFLICT,
        "This visit changed. Refresh to see the latest status.",
      );
    }
    assertTransition(visit.status, transition.from);

    if (action === "enter") {
      if (now.getTime() < visit.expected_at.getTime() - VISIT_WINDOW_MINUTES_BEFORE * MINUTE_MS) {
        throw conflict(ERROR_CODES.VISIT_NOT_YET_VALID, "This visit is not yet valid for entry.");
      }
      const approver = await queryOne(
        client,
        `SELECT u.id FROM visits v JOIN users u
           ON u.id = v.decided_by AND u.society_id = v.society_id AND u.flat_id = v.flat_id
          WHERE v.id = $1 AND u.active AND u.role = 'resident' AND u.occupancy_start <= v.decided_at`,
        [id],
      );
      if (!approver) {
        throw conflict(
          ERROR_CODES.VISIT_EXPIRED,
          "The approving resident no longer lives at this flat.",
        );
      }
    }

    const decision = transition.role === "resident";
    await client.query(
      `UPDATE visits SET
         status = $2, version = version + 1,
         decided_by = CASE WHEN $5::boolean THEN $3::uuid ELSE decided_by END,
         decided_at = CASE WHEN $5 THEN $4::timestamptz ELSE decided_at END,
         entered_at = CASE WHEN $2 = 'inside' THEN $4 ELSE entered_at END,
         exited_at = CASE WHEN $2 = 'exited' THEN $4 ELSE exited_at END
       WHERE id = $1 AND society_id = $6`,
      [id, transition.to, actor.id, now, decision, actor.society_id],
    );
    await auditVisit(client, actor, id, action, requestId, now);
    return visitResponse(await findVisit(client, actor, now, id));
  });
}

function assertTransition(current: VisitState, required: VisitState): void {
  if (current === "expired") {
    throw conflict(ERROR_CODES.VISIT_EXPIRED, "This visit has expired.");
  }
  if (current !== required) {
    throw conflict(ERROR_CODES.INVALID_TRANSITION, "That action is not available for this visit.");
  }
}
