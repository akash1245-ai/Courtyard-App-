import {
  COMPLAINT_PRIORITY_LABELS,
  COMPLAINT_STATE_LABELS,
  type ComplaintPriority,
  type ComplaintState,
  ERROR_CODES,
} from "@courtyard/contracts";
import type { PoolClient } from "pg";
import { writeAudit } from "../../platform/audit";
import type { Clock } from "../../platform/clock";
import { queryOne } from "../../platform/db";
import { conflict, forbidden, notFound } from "../../platform/errors";
import { beginIdempotency, saveIdempotency } from "../../platform/idempotency";
import type { AuthUser } from "../../types/auth";
import type { ValidatedUpload } from "../files/upload-validation";
import type { ComplaintChange, ComplaintForm } from "./inputs";
import { getComplaint, lockComplaint } from "./queries";

type UpdateKind = "created" | ComplaintChange["kind"];

interface ComplaintWriter {
  client: PoolClient;
  actor: AuthUser;
  requestId: string;
  clock: Clock;
}

async function appendUpdate(
  { client, actor, requestId }: ComplaintWriter,
  id: string,
  kind: UpdateKind,
  body: string,
  now: Date,
): Promise<void> {
  await client.query(
    `INSERT INTO updates (society_id, complaint_id, actor_id, kind, body, created_at)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [actor.societyId, id, actor.id, kind, body, now],
  );
  await writeAudit(client, {
    societyId: actor.societyId,
    actorId: actor.id,
    entity: "complaint",
    entityId: id,
    action: kind,
    requestId,
    now,
  });
}

/** Create a ticket once per active retry key, including any prevalidated photo. */
export async function createComplaint(
  writer: ComplaintWriter,
  form: ComplaintForm,
  key: string,
  fingerprint: Buffer,
  image?: ValidatedUpload,
) {
  const { client, actor, clock } = writer;
  if (actor.role !== "resident" || !actor.flatId) throw forbidden();
  const now = clock.now();
  const retry = { client, userId: actor.id, key, fingerprint, now };
  const existing = await beginIdempotency(retry);
  if (existing.kind === "replay") return getComplaint(client, actor, existing.resourceId);

  const created = await queryOne<{ id: string }>(
    client,
    `INSERT INTO complaints
      (society_id, author_id, flat_id, category, description, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $6)
     RETURNING id`,
    [actor.societyId, actor.id, actor.flatId, form.category, form.description, now],
  );
  if (!created) throw new Error("Creating a complaint returned no ID");
  if (image) {
    await client.query(
      `INSERT INTO files (society_id, complaint_id, filename, mime, content)
       VALUES ($1, $2, $3, $4, $5)`,
      [actor.societyId, created.id, image.filename, image.mimetype, image.buffer],
    );
  }
  await appendUpdate(writer, created.id, "created", "Complaint submitted.", now);
  await saveIdempotency({ ...retry, resourceId: created.id });
  return getComplaint(client, actor, created.id);
}

interface ChangeDetails {
  body: string;
  staffId?: string;
  status?: ComplaintState;
  priority?: ComplaintPriority;
  resolution?: string;
}

const PREVIOUS_STATUS = {
  in_progress: "assigned",
  resolved: "in_progress",
  closed: "resolved",
} as const;

async function describeChange(
  { client, actor }: ComplaintWriter,
  complaint: Awaited<ReturnType<typeof lockComplaint>>,
  change: ComplaintChange,
): Promise<ChangeDetails> {
  const { status, author_id: authorId } = complaint;
  if (status === "closed" && change.kind !== "feedback") {
    throw conflict(ERROR_CODES.COMPLAINT_CLOSED, "This complaint is closed.");
  }
  switch (change.kind) {
    case "assignment": {
      if (status !== "open" && status !== "assigned" && status !== "in_progress") {
        throw conflict(ERROR_CODES.INVALID_TRANSITION, "This complaint can no longer be assigned.");
      }
      const staff = await queryOne<{ name: string }>(
        client,
        "SELECT name FROM staff WHERE society_id = $1 AND id = $2 AND active FOR SHARE",
        [actor.societyId, change.staffId],
      );
      if (!staff) throw notFound("We could not find that active staff member.");
      return {
        staffId: change.staffId,
        status: status === "open" ? "assigned" : status,
        body: `${status === "open" ? "Assigned" : "Reassigned"} to ${staff.name}.`,
      };
    }
    case "priority":
      return {
        priority: change.priority,
        body: `Priority set to ${COMPLAINT_PRIORITY_LABELS[change.priority]}.`,
      };
    case "status":
      if (PREVIOUS_STATUS[change.status] !== status) {
        throw conflict(ERROR_CODES.INVALID_TRANSITION, "This status change is not allowed.");
      }
      return {
        status: change.status,
        ...(change.resolution === undefined ? {} : { resolution: change.resolution }),
        body: `Status set to ${COMPLAINT_STATE_LABELS[change.status]}.`,
      };
    case "feedback":
      if (actor.role !== "resident" || actor.id !== authorId) throw forbidden();
      if (status !== "resolved" && status !== "closed") {
        throw conflict(
          ERROR_CODES.FEEDBACK_NOT_ALLOWED,
          "Leave feedback once the complaint is resolved.",
        );
      }
      return { body: change.body };
    case "comment":
      return { body: change.body };
  }
}

/** Apply one change and append its timeline and audit records in the caller's transaction. */
export async function changeComplaint(
  writer: ComplaintWriter,
  id: string,
  change: ComplaintChange,
) {
  const { client, actor, clock } = writer;
  const complaint = await lockComplaint(client, actor, id);
  if (change.version !== complaint.version) {
    throw conflict(ERROR_CODES.VERSION_CONFLICT, "This complaint changed. Refresh and try again.");
  }
  const details = await describeChange(writer, complaint, change);
  const now = clock.now();
  await client.query(
    `UPDATE complaints SET
       status = COALESCE($3, status),
       staff_id = COALESCE($4, staff_id),
       priority = COALESCE($5, priority),
       resolution = COALESCE($6, resolution),
       version = version + 1,
       updated_at = $7
     WHERE society_id = $1 AND id = $2`,
    [
      actor.societyId,
      id,
      details.status ?? null,
      details.staffId ?? null,
      details.priority ?? null,
      details.resolution ?? null,
      now,
    ],
  );
  await appendUpdate(writer, id, change.kind, details.body, now);
  return getComplaint(client, actor, id);
}
