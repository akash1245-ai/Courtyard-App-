import { ERROR_CODES, LIMITS, pageQuerySchema, uuidSchema } from "@courtyard/contracts";
import { z } from "zod";
import { canonicalJson, sha256Hex } from "../../platform/crypto";
import { decodeCursor, encodeCursor } from "../../platform/cursor";
import { type Queryable, queryMany } from "../../platform/db";
import { badRequest } from "../../platform/errors";
import type { AuthUser } from "../../types/auth";
import { type UserRow, userColumns } from "../identity/session";

export interface Society {
  id: string;
  name: string;
  address: string;
  timezone: string;
  version: number;
}

interface Block {
  id: string;
  name: string;
}

interface Flat {
  id: string;
  label: string;
  blockId: string;
}

interface Staff {
  id: string;
  name: string;
  trade: string;
  active: boolean;
}

const pageShape = { ...pageQuerySchema.shape, cursor: z.string().max(2048).min(1).optional() };
export const directoryPageQuery = z.strictObject(pageShape);
export const flatsPageQuery = z.strictObject({
  ...pageShape,
  blockId: uuidSchema.transform((value) => value.toLowerCase()).optional(),
});

type Directory = { blocks: Block; flats: Flat; staff: Staff; residents: UserRow };
type DirectoryPageQuery = z.infer<typeof flatsPageQuery>;
const directories = {
  blocks: { table: "blocks", columns: "id, name", sort: "name", filter: "" },
  flats: {
    table: "flats",
    columns: 'id, label, block_id AS "blockId"',
    sort: "label",
    filter: "AND ($5::uuid IS NULL OR block_id = $5)",
  },
  staff: { table: "staff", columns: "id, name, trade, active", sort: "name", filter: "" },
  residents: {
    table: "users",
    columns: userColumns,
    sort: "name",
    filter: "AND role = 'resident'",
  },
} as const;

/** Read an allowlisted directory using tenant- and filter-bound keyset pagination. */
export async function listDirectory<Key extends keyof Directory>(
  db: Queryable,
  actor: AuthUser,
  key: Key,
  query: DirectoryPageQuery,
): Promise<{ items: Directory[Key][]; nextCursor?: string }> {
  const { table, columns, sort, filter } = directories[key];
  const limit = query.limit ?? LIMITS.defaultPageSize;
  const queryHash = sha256Hex(
    canonicalJson({
      actor: actor.id,
      society: actor.societyId,
      role: actor.role,
      directory: key,
      blockId: query.blockId,
    }),
  );
  const last = query.cursor ? decodeCursor(query.cursor, { sort, queryHash }) : undefined;
  if (last && (typeof last.value !== "string" || last.value.includes("\0"))) {
    throw badRequest(
      "This page link is no longer valid. Start again from the first page.",
      ERROR_CODES.INVALID_CURSOR,
    );
  }
  const params = [actor.societyId, last?.value ?? null, last?.id ?? null, limit + 1];
  const rows = await queryMany<Directory[Key]>(
    db,
    `SELECT ${columns} FROM ${table}
      WHERE society_id = $1
        AND ($2::text IS NULL OR (${sort}, id) > ($2, $3::uuid))
        ${filter}
      ORDER BY ${sort}, id LIMIT $4`,
    key === "flats" ? [...params, query.blockId ?? null] : params,
  );
  const items = rows.slice(0, limit);
  const next = rows.length > limit ? rows[limit - 1] : undefined;
  return next
    ? {
        items,
        nextCursor: encodeCursor({
          v: 1,
          sort,
          value: "label" in next ? next.label : next.name,
          id: next.id,
          q: queryHash,
        }),
      }
    : { items };
}
