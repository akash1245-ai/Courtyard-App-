import { type components, ERROR_CODES, LIMITS } from "@courtyard/contracts";
import type { PoolClient } from "pg";
import { canonicalJson, sha256Base64Url } from "../../platform/crypto";
import { assertLimit, decodeCursor, encodeCursor } from "../../platform/cursor";
import { queryMany, queryOne } from "../../platform/db";
import { badRequest, notFound } from "../../platform/errors";
import type { AuthUser } from "../../types/auth";
import type { ComplaintQuery } from "./inputs";

type Complaint = components["schemas"]["Complaint"];
type ComplaintPage = components["schemas"]["ComplaintPage"];

interface ComplaintRow {
  id: string;
  flat_id: string;
  author_id: string;
  status: Complaint["status"];
  priority: Complaint["priority"];
  staff_id: string | null;
  assignee: string | null;
  resolution: string | null;
  version: number;
  created_at: Date;
  updated_at: Date;
  category: Complaint["category"];
  description: string;
  files: Complaint["files"];
  updates: Complaint["updates"];
}

const COMPLAINT_SCOPE = `c.society_id = $1 AND ($2::boolean OR c.author_id = $3)`;
const COMPLAINT_SORT = "createdAt:desc";
// Keep microseconds in the cursor even though the response's Date fields use milliseconds.
const CURSOR_TIMESTAMP = /^(?!0000)\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/;

const COMPLAINT_PROJECTION = `
  c.id, c.flat_id, c.author_id, c.status, c.priority, c.staff_id, s.name AS assignee,
  c.resolution, c.version, c.created_at, c.updated_at, c.category, c.description,
  COALESCE((
    SELECT jsonb_agg(jsonb_build_object(
      'id', f.id, 'filename', f.filename, 'mime', f.mime, 'size', octet_length(f.content)
    ) ORDER BY f.id)
      FROM files f
     WHERE f.society_id = c.society_id AND f.complaint_id = c.id
  ), '[]'::jsonb) AS files,
  COALESCE((
    SELECT jsonb_agg(jsonb_build_object(
      'id', u.id, 'kind', u.kind, 'body', u.body, 'actorName', a.name,
      'createdAt', to_char(u.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
    ) ORDER BY u.created_at, u.id)
      FROM updates u
      JOIN users a ON a.society_id = u.society_id AND a.id = u.actor_id
     WHERE u.society_id = c.society_id AND u.complaint_id = c.id
  ), '[]'::jsonb) AS updates`;

function complaintScope(actor: AuthUser): [string, boolean, string] {
  return [actor.societyId, actor.role === "admin", actor.id];
}

function complaintResponse(row: ComplaintRow): Complaint {
  return {
    id: row.id,
    flatId: row.flat_id,
    authorId: row.author_id,
    status: row.status,
    priority: row.priority,
    ...(row.staff_id === null ? {} : { staffId: row.staff_id }),
    ...(row.assignee === null ? {} : { assignee: row.assignee }),
    ...(row.resolution === null ? {} : { resolution: row.resolution }),
    version: row.version,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
    files: row.files,
    updates: row.updates,
    category: row.category,
    description: row.description,
  };
}

/** View a complaint in the actor's scope with its append-only history and file metadata. */
export async function getComplaint(
  client: PoolClient,
  actor: AuthUser,
  id: string,
): Promise<Complaint> {
  const complaint = await queryOne<ComplaintRow>(
    client,
    `SELECT ${COMPLAINT_PROJECTION}
       FROM complaints c
       LEFT JOIN staff s ON s.society_id = c.society_id AND s.id = c.staff_id
      WHERE ${COMPLAINT_SCOPE} AND c.id = $4`,
    [...complaintScope(actor), id],
  );
  if (!complaint) throw notFound();
  return complaintResponse(complaint);
}

/** Lock an authorized parent before checking its version and mutating the complaint. */
export async function lockComplaint(client: PoolClient, actor: AuthUser, id: string) {
  const complaint = await queryOne<Pick<ComplaintRow, "author_id" | "status" | "version">>(
    client,
    `SELECT c.author_id, c.status, c.version FROM complaints c
      WHERE ${COMPLAINT_SCOPE} AND c.id = $4 FOR UPDATE`,
    [...complaintScope(actor), id],
  );
  if (!complaint) throw notFound();
  return complaint;
}

/** Page over filtered, scoped complaints before loading their history. */
export async function listComplaints(
  client: PoolClient,
  actor: AuthUser,
  query: ComplaintQuery,
): Promise<ComplaintPage> {
  const { limit, cursor, ...filters } = query;
  const size = assertLimit(limit, LIMITS.defaultPageSize, LIMITS.maxPageSize);
  const scope = complaintScope(actor);
  const queryHash = sha256Base64Url(canonicalJson({ scope, filters }));
  const boundary = cursor ? decodeCursor(cursor, { sort: COMPLAINT_SORT, queryHash }) : undefined;
  if (
    boundary &&
    (typeof boundary.value !== "string" ||
      !CURSOR_TIMESTAMP.test(boundary.value) ||
      !Number.isFinite(Date.parse(boundary.value)) ||
      new Date(boundary.value).toISOString().slice(0, 19) !== boundary.value.slice(0, 19))
  ) {
    throw badRequest("Start again from the first page.", ERROR_CODES.INVALID_CURSOR);
  }

  const rows = await queryMany<ComplaintRow & { cursor_at: string }>(
    client,
    `WITH page AS (
       SELECT c.* FROM complaints c
        WHERE ${COMPLAINT_SCOPE}
          AND ($4::text IS NULL OR c.category = $4)
          AND ($5::text IS NULL OR c.status = $5)
          AND ($6::text IS NULL OR c.priority = $6)
          AND ($7::timestamptz IS NULL OR (c.created_at, c.id) < ($7, $8::uuid))
        ORDER BY c.created_at DESC, c.id DESC
        LIMIT $9
     )
     SELECT ${COMPLAINT_PROJECTION},
            to_char(c.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS cursor_at
       FROM page c
       LEFT JOIN staff s ON s.society_id = c.society_id AND s.id = c.staff_id
      ORDER BY c.created_at DESC, c.id DESC`,
    [
      ...scope,
      filters.category ?? null,
      filters.status ?? null,
      filters.priority ?? null,
      boundary?.value ?? null,
      boundary?.id ?? null,
      size + 1,
    ],
  );
  const items = rows.slice(0, size).map(complaintResponse);
  const last = rows[size - 1];
  if (!last || rows.length <= size) return { items };
  return {
    items,
    nextCursor: encodeCursor({
      v: 1,
      sort: COMPLAINT_SORT,
      value: last.cursor_at,
      id: last.id,
      q: queryHash,
    }),
  };
}
