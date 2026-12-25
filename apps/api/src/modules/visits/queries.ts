import { type components, ERROR_CODES, LIMITS } from "@courtyard/contracts";
import type { PoolClient } from "pg";
import { canonicalJson, sha256Base64Url } from "../../platform/crypto";
import { assertLimit, decodeCursor, encodeCursor } from "../../platform/cursor";
import { queryMany, queryOne, withTransaction } from "../../platform/db";
import { badRequest, notFound } from "../../platform/errors";
import type { AppDeps, AuthSession } from "../../types/auth";
import type { VisitsQuery } from "./inputs";
import { VISIT_SCOPE, type VisitActor, visitContext, visitScope } from "./scope";

type Visit = components["schemas"]["Visit"];
type VisitPage = components["schemas"]["VisitPage"];

interface VisitRow {
  id: string;
  flat_id: string;
  source: Visit["source"];
  status: Visit["status"];
  expected_at: Date;
  expires_at: Date;
  created_at: Date;
  decided_at: Date | null;
  entered_at: Date | null;
  exited_at: Date | null;
  version: number;
  visitor_name: string;
  mobile: string;
  purpose: string;
}

// The cutoff is bound once per request; status filtering uses the same expression as detail.
const VISIT_PROJECTION = `
  id, flat_id, source, expected_at, expires_at, created_at, decided_at, entered_at, exited_at,
  version, visitor_name, concat('••••', right(mobile, 4)) AS mobile, purpose,
  CASE WHEN status IN ('pending', 'approved') AND expires_at <= $4::timestamptz
       THEN 'expired' ELSE status END AS status`;

const VISIT_SORT = "expectedAt:desc";
// PostgreSQL timestamps have more precision than Date; preserve it in pagination boundaries.
const CURSOR_TIMESTAMP = /^(?!0000)\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/;

/** Convert a masked database row to the public contract. */
export function visitResponse(row: VisitRow): Visit {
  return {
    id: row.id,
    flatId: row.flat_id,
    source: row.source,
    status: row.status,
    expectedAt: row.expected_at.toISOString(),
    expiresAt: row.expires_at.toISOString(),
    createdAt: row.created_at.toISOString(),
    ...(row.decided_at ? { decidedAt: row.decided_at.toISOString() } : {}),
    ...(row.entered_at ? { enteredAt: row.entered_at.toISOString() } : {}),
    ...(row.exited_at ? { exitedAt: row.exited_at.toISOString() } : {}),
    version: row.version,
    visitorName: row.visitor_name,
    mobile: row.mobile,
    purpose: row.purpose,
  };
}

/** Read an authorized visit with effective expiry, including create retries. */
export async function findVisit(
  client: PoolClient,
  actor: VisitActor,
  now: Date,
  id: string,
): Promise<VisitRow> {
  const visit = await queryOne<VisitRow>(
    client,
    `SELECT ${VISIT_PROJECTION} FROM visits WHERE ${VISIT_SCOPE} AND id = $5`,
    [...visitScope(actor), now, id],
  );
  if (!visit) throw notFound();
  return visit;
}

/** Use one read snapshot for the actor, their occupancy, and all visit results. */
async function readVisits<T>(
  deps: AppDeps,
  auth: AuthSession,
  work: (client: PoolClient, actor: VisitActor, now: Date) => Promise<T>,
): Promise<T> {
  return withTransaction(deps.pool, async (client) => {
    await client.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY");
    const { actor, now } = await visitContext(client, deps.clock, auth);
    return work(client, actor, now);
  });
}

/** Find a single visit within the reader's current scope. */
export async function getVisit(deps: AppDeps, auth: AuthSession, id: string): Promise<Visit> {
  return readVisits(deps, auth, async (client, actor, now) =>
    visitResponse(await findVisit(client, actor, now, id)),
  );
}

/** List authorized visits using literal prefix search and stable descending keyset pagination. */
export async function listVisits(
  deps: AppDeps,
  auth: AuthSession,
  query: VisitsQuery,
): Promise<VisitPage> {
  return readVisits(deps, auth, async (client, actor, now) => {
    const { cursor, limit, ...filters } = query;
    const size = assertLimit(limit, LIMITS.defaultPageSize, LIMITS.maxPageSize);
    const scope = visitScope(actor);
    const queryHash = sha256Base64Url(canonicalJson({ scope, actorId: actor.id, filters }));
    const boundary = cursor ? decodeCursor(cursor, { sort: VISIT_SORT, queryHash }) : undefined;
    if (
      boundary &&
      (typeof boundary.value !== "string" ||
        !CURSOR_TIMESTAMP.test(boundary.value) ||
        !Number.isFinite(Date.parse(boundary.value)) ||
        new Date(boundary.value).toISOString().slice(0, 19) !== boundary.value.slice(0, 19))
    ) {
      throw badRequest("Start again from the first page.", ERROR_CODES.INVALID_CURSOR);
    }

    const rows = await queryMany<VisitRow & { cursor_at: string }>(
      client,
      `SELECT scoped.*, to_char(expected_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS cursor_at
         FROM (
           SELECT ${VISIT_PROJECTION} FROM visits
            WHERE ${VISIT_SCOPE}
              AND ($5::uuid IS NULL OR flat_id = $5)
              AND ($6::timestamptz IS NULL OR expected_at >= $6)
              AND ($7::timestamptz IS NULL OR expected_at < $7)
              AND ($8::text IS NULL OR starts_with(lower(visitor_name), lower($8)))
         ) scoped
        WHERE ($9::text IS NULL OR status = $9)
          AND ($10::timestamptz IS NULL OR (expected_at, id) < ($10, $11::uuid))
        ORDER BY expected_at DESC, id DESC
        LIMIT $12`,
      [
        ...scope,
        now,
        filters.flatId ?? null,
        filters.from ? new Date(filters.from) : null,
        filters.before ? new Date(filters.before) : null,
        filters.search ?? null,
        filters.status ?? null,
        boundary?.value ?? null,
        boundary?.id ?? null,
        size + 1,
      ],
    );
    const items = rows.slice(0, size).map(visitResponse);
    const last = rows[size - 1];
    if (rows.length <= size || !last) return { items };
    return {
      items,
      nextCursor: encodeCursor({
        v: 1,
        sort: VISIT_SORT,
        value: last.cursor_at,
        id: last.id,
        q: queryHash,
      }),
    };
  });
}
