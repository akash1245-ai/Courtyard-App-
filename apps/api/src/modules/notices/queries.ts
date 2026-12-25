import { type components, ERROR_CODES, isoDateTimeSchema, LIMITS } from "@courtyard/contracts";
import { canonicalJson, sha256Hex } from "../../platform/crypto";
import { decodeCursor, encodeCursor } from "../../platform/cursor";
import { type Queryable, queryMany, queryOne } from "../../platform/db";
import { badRequest, forbidden, notFound } from "../../platform/errors";
import type { AuthUser } from "../../types/auth";
import type { NoticeQuery } from "./validation";

type Notice = components["schemas"]["Notice"];
type NoticeRow = Omit<Notice, "createdAt" | "publishedAt" | "read"> & {
  createdAt: Date;
  publishedAt: Date | null;
  read: boolean | null;
};

/**
 * Shared notice visibility predicate for alias `n`. Bind `$1` society ID,
 * `$2` role and `$3` flat ID using `noticeVisibilityParams`. Use in the same
 * statement as the protected read, with the actor rechecked in its transaction.
 */
export const noticeVisibilitySql = `
  n.society_id = $1::uuid
  AND (
    $2::text = 'admin'
    OR (
      $2::text = 'resident' AND n.published_at IS NOT NULL
      AND (
        n.audience = 'all'
        OR (
          n.audience = 'blocks'
          AND EXISTS (
            SELECT 1 FROM targets t
            JOIN flats f ON f.society_id = t.society_id AND f.block_id = t.block_id
            WHERE t.society_id = n.society_id AND t.notice_id = n.id AND f.id = $3::uuid
          )
        )
      )
    )
  )`;

/** Bind visibility parameters in order, before any caller-specific parameters. */
export function noticeVisibilityParams(actor: AuthUser): [string, AuthUser["role"], string | null] {
  return [actor.societyId, actor.role, actor.flatId];
}

const receiptExists = `EXISTS (
  SELECT 1 FROM receipts r
  WHERE r.society_id = n.society_id AND r.notice_id = n.id
    AND r.user_id = $4::uuid AND r.version = n.version
)`;

const noticeColumns = `
  n.id, n.title, n.body, n.category, n.audience, n.version,
  n.created_at AS "createdAt", n.published_at AS "publishedAt",
  CASE WHEN $2::text = 'resident' THEN ${receiptExists} END AS read,
  ARRAY(
    SELECT t.block_id FROM targets t
    WHERE t.society_id = n.society_id AND t.notice_id = n.id
    ORDER BY t.block_id
  ) AS "blockIds",
  COALESCE((
    SELECT jsonb_agg(jsonb_build_object(
      'id', f.id, 'filename', f.filename, 'mime', f.mime, 'size', octet_length(f.content)
    ) ORDER BY f.id)
    FROM files f WHERE f.society_id = n.society_id AND f.notice_id = n.id
  ), '[]'::jsonb) AS files`;

function publicNotice(row: NoticeRow): Notice {
  const {
    id,
    title,
    body,
    category,
    audience,
    version,
    createdAt,
    publishedAt,
    read,
    blockIds,
    files,
  } = row;
  return {
    id,
    title,
    body,
    category,
    audience,
    version,
    blockIds,
    files,
    createdAt: createdAt.toISOString(),
    ...(publishedAt ? { publishedAt: publishedAt.toISOString() } : {}),
    ...(read === null ? {} : { read }),
  };
}

/** Fetch one visible notice and its current attachment metadata and receipt. */
export async function getNotice(db: Queryable, actor: AuthUser, id: string): Promise<Notice> {
  const row = await queryOne<NoticeRow>(
    db,
    `SELECT ${noticeColumns} FROM notices n WHERE ${noticeVisibilitySql} AND n.id = $5`,
    [...noticeVisibilityParams(actor), actor.id, id],
  );
  if (!row) throw notFound();
  return publicNotice(row);
}

/** Lock a visible notice, then recheck audience against a fresh post-lock snapshot. */
export async function lockNotice(db: Queryable, actor: AuthUser, id: string): Promise<Notice> {
  const row = await queryOne<{ id: string }>(
    db,
    `SELECT n.id FROM notices n WHERE ${noticeVisibilitySql} AND n.id = $4 FOR UPDATE OF n`,
    [...noticeVisibilityParams(actor), id],
  );
  if (!row) throw notFound();
  // A concurrent edit can replace target rows while we wait for the parent lock.
  return getNotice(db, actor, id);
}

/** List visible notices with all filters applied before keyset pagination. */
export async function listNotices(
  db: Queryable,
  actor: AuthUser,
  query: NoticeQuery,
): Promise<components["schemas"]["NoticePage"]> {
  if (actor.role === "resident" && query.published === false) throw forbidden();
  if (actor.role === "admin" && query.unread !== undefined) throw forbidden();

  const published = actor.role === "resident" ? true : query.published;
  const sort = published === true ? "published_at" : "created_at";
  const limit = query.limit ?? LIMITS.defaultPageSize;
  const queryHash = sha256Hex(
    canonicalJson({
      list: "notices",
      actor: actor.id,
      scope: noticeVisibilityParams(actor),
      published,
      category: query.category,
      unread: query.unread,
    }),
  );
  const cursor = query.cursor ? decodeCursor(query.cursor, { sort, queryHash }) : undefined;
  if (
    cursor &&
    (typeof cursor.value !== "string" ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/.test(cursor.value) ||
      !isoDateTimeSchema.safeParse(cursor.value).success ||
      cursor.value.startsWith("0000"))
  ) {
    throw badRequest(
      "This page link is no longer valid. Start again from the first page.",
      ERROR_CODES.INVALID_CURSOR,
    );
  }

  // Keep the database timestamp's full precision in the cursor, not the JS Date's milliseconds.
  const rows = await queryMany<NoticeRow & { sortValue: string }>(
    db,
    `SELECT ${noticeColumns},
            to_char(n.${sort} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS "sortValue"
       FROM notices n
      WHERE ${noticeVisibilitySql}
        AND ($5::boolean IS NULL OR (n.published_at IS NOT NULL) = $5)
        AND ($6::text IS NULL OR n.category = $6)
        AND ($7::boolean IS NULL OR (NOT ${receiptExists}) = $7)
        AND ($8::timestamptz IS NULL OR (n.${sort}, n.id) < ($8, $9::uuid))
      ORDER BY n.${sort} DESC, n.id DESC LIMIT $10`,
    [
      ...noticeVisibilityParams(actor),
      actor.id,
      published ?? null,
      query.category ?? null,
      query.unread ?? null,
      cursor?.value ?? null,
      cursor?.id ?? null,
      limit + 1,
    ],
  );
  const items = rows.slice(0, limit).map(publicNotice);
  const last = rows.length > limit ? rows[limit - 1] : undefined;
  return last
    ? {
        items,
        nextCursor: encodeCursor({ v: 1, sort, value: last.sortValue, id: last.id, q: queryHash }),
      }
    : { items };
}
