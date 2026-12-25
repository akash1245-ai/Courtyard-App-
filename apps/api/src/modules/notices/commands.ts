import { ERROR_CODES } from "@courtyard/contracts";
import type { PoolClient } from "pg";
import { writeAudit } from "../../platform/audit";
import type { Clock } from "../../platform/clock";
import { queryMany, queryOne } from "../../platform/db";
import { conflict, validationFailed } from "../../platform/errors";
import { beginIdempotency, saveIdempotency } from "../../platform/idempotency";
import type { AuthUser } from "../../types/auth";
import { getNotice, lockNotice } from "./queries";
import {
  checkAudience,
  type DraftInput,
  type EditInput,
  type NoticeAttachment,
} from "./validation";

interface NoticeWriter {
  client: PoolClient;
  actor: AuthUser;
  clock: Clock;
  requestId: string;
}

function audit(
  { client, actor, requestId }: NoticeWriter,
  id: string,
  action: "created" | "updated" | "published" | "read",
  now: Date,
): Promise<void> {
  return writeAudit(client, {
    societyId: actor.societyId,
    actorId: actor.id,
    requestId,
    entity: "notice",
    entityId: id,
    action,
    now,
  });
}

function assertVersion(actual: number, submitted: number): void {
  if (actual !== submitted) {
    throw conflict(ERROR_CODES.VERSION_CONFLICT, "This notice changed. Refresh and try again.");
  }
}

async function validateBlocks(
  { client, actor }: NoticeWriter,
  audience: DraftInput["audience"],
  blockIds: string[],
): Promise<void> {
  checkAudience(audience, blockIds);
  if (!blockIds.length) return;
  const rows = await queryMany<{ id: string }>(
    client,
    "SELECT id FROM blocks WHERE society_id = $1 AND id = ANY($2::uuid[])",
    [actor.societyId, blockIds],
  );
  if (rows.length !== blockIds.length) {
    throw validationFailed([
      { path: "blockIds", message: "Select only blocks from this society." },
    ]);
  }
}

async function addTargets(
  { client, actor }: NoticeWriter,
  id: string,
  blockIds: string[],
): Promise<void> {
  if (!blockIds.length) return;
  await client.query(
    `INSERT INTO targets (society_id, notice_id, block_id)
     SELECT $1, $2, block.id FROM unnest($3::uuid[]) AS block(id)`,
    [actor.societyId, id, blockIds],
  );
}

async function addAttachments(
  { client, actor }: NoticeWriter,
  id: string,
  attachments: NoticeAttachment[],
): Promise<void> {
  for (const attachment of attachments) {
    await client.query(
      `INSERT INTO files (society_id, notice_id, filename, mime, content)
       VALUES ($1, $2, $3, $4, $5)`,
      [actor.societyId, id, attachment.filename, attachment.mimetype, attachment.buffer],
    );
  }
}

/** Create a draft, or return its current visible state for an identical retry. */
export async function createDraft(
  writer: NoticeWriter,
  content: DraftInput,
  key: string,
  fingerprint: Buffer,
  attachments: NoticeAttachment[],
) {
  const { client, actor, clock } = writer;
  const now = clock.now();
  const retry = { client, userId: actor.id, key, fingerprint, now };
  const existing = await beginIdempotency(retry);
  if (existing.kind === "replay") return getNotice(client, actor, existing.resourceId);

  await validateBlocks(writer, content.audience, content.blockIds);
  const created = await queryOne<{ id: string }>(
    client,
    `INSERT INTO notices (society_id, author_id, title, body, category, audience, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
    [
      actor.societyId,
      actor.id,
      content.title,
      content.body,
      content.category,
      content.audience,
      now,
    ],
  );
  if (!created) throw new Error("Creating a notice returned no ID.");

  const { id } = created;
  await addTargets(writer, id, content.blockIds);
  await addAttachments(writer, id, attachments);
  await saveIdempotency({ ...retry, resourceId: id });
  await audit(writer, id, "created", now);
  return getNotice(client, actor, id);
}

/** Replace content, audience and attachments without changing publication time. */
export async function updateNotice(
  writer: NoticeWriter,
  id: string,
  content: EditInput,
  attachments: NoticeAttachment[],
) {
  const { client, actor, clock } = writer;
  const current = await lockNotice(client, actor, id);
  assertVersion(current.version, content.version);
  await validateBlocks(writer, content.audience, content.blockIds);

  const fileIds = new Set(current.files.map((file) => file.id));
  if (!content.keepFileIds.every((fileId) => fileIds.has(fileId))) {
    throw validationFailed([
      { path: "keepFileIds", message: "Retain only attachments on this notice." },
    ]);
  }

  await client.query(
    `UPDATE notices SET title = $3, body = $4, category = $5, audience = $6, version = version + 1
     WHERE society_id = $1 AND id = $2`,
    [actor.societyId, id, content.title, content.body, content.category, content.audience],
  );
  await client.query("DELETE FROM targets WHERE society_id = $1 AND notice_id = $2", [
    actor.societyId,
    id,
  ]);
  await addTargets(writer, id, content.blockIds);
  await client.query(
    `DELETE FROM files
     WHERE society_id = $1 AND notice_id = $2 AND NOT (id = ANY($3::uuid[]))`,
    [actor.societyId, id, content.keepFileIds],
  );
  await addAttachments(writer, id, attachments);
  await audit(writer, id, "updated", clock.now());
  return getNotice(client, actor, id);
}

/** Publish a draft once, after validating its stored audience again. */
export async function publishNotice(writer: NoticeWriter, id: string, version: number) {
  const { client, actor, clock } = writer;
  const current = await lockNotice(client, actor, id);
  assertVersion(current.version, version);
  if (current.publishedAt) {
    throw conflict(ERROR_CODES.NOTICE_ALREADY_PUBLISHED, "This notice is already published.");
  }
  await validateBlocks(writer, current.audience, current.blockIds);

  const now = clock.now();
  await client.query(
    "UPDATE notices SET published_at = $3, version = version + 1 WHERE society_id = $1 AND id = $2",
    [actor.societyId, id, now],
  );
  await audit(writer, id, "published", now);
  return getNotice(client, actor, id);
}

/** Record one resident's receipt for the current notice version without bumping it. */
export async function markNoticeRead(writer: NoticeWriter, id: string, version: number) {
  const { client, actor, clock } = writer;
  const current = await lockNotice(client, actor, id);
  assertVersion(current.version, version);

  const now = clock.now();
  const inserted = await client.query(
    `INSERT INTO receipts (society_id, notice_id, user_id, version, read_at)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (notice_id, user_id, version) DO NOTHING`,
    [actor.societyId, id, actor.id, version, now],
  );
  if (inserted.rowCount === 1) await audit(writer, id, "read", now);
  return { ...current, read: true };
}
