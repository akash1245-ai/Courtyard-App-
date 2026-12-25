import { randomUUID } from "node:crypto";
import type { QueryResultRow } from "pg";
import { hashDemoPassword } from "./password";
import type { Queryable } from "./pool";

export { DEMO_PASSWORD } from "./password";

export type Role = "admin" | "resident" | "security";
export type VisitState = "pending" | "approved" | "rejected" | "expired" | "inside" | "exited";
export type VisitSource = "invite" | "walk_in";
export type ComplaintCategory =
  "plumbing" | "electrical" | "security" | "housekeeping" | "maintenance";
export type Priority = "low" | "normal" | "high" | "urgent";
export type ComplaintState = "open" | "assigned" | "in_progress" | "resolved" | "closed";
export type UpdateKind = "created" | "assignment" | "status" | "comment" | "feedback" | "priority";
export type NoticeAudience = "all" | "blocks";
export type NoticeCategory = "general" | "maintenance" | "events" | "emergency";

export interface SocietyRow {
  id: string;
  name: string;
  address: string;
  timezone: string;
  version: number;
}

export interface BlockRow {
  id: string;
  society_id: string;
  name: string;
}

export interface FlatRow {
  id: string;
  society_id: string;
  block_id: string;
  label: string;
}

export interface UserRow {
  id: string;
  society_id: string;
  name: string;
  email: string;
  password_hash: string;
  role: Role;
  occupancy_start: Date;
  flat_id: string | null;
  active: boolean;
  version: number;
}

export interface StaffRow {
  id: string;
  society_id: string;
  name: string;
  trade: string;
  active: boolean;
}

export interface VisitRow {
  id: string;
  society_id: string;
  flat_id: string;
  created_by: string;
  visitor_name: string;
  mobile: string;
  purpose: string;
  source: VisitSource;
  status: VisitState;
  created_at: Date;
  expected_at: Date;
  expires_at: Date;
  decided_by: string | null;
  decided_at: Date | null;
  entered_at: Date | null;
  exited_at: Date | null;
  version: number;
}

export interface ComplaintRow {
  id: string;
  society_id: string;
  author_id: string;
  flat_id: string;
  category: ComplaintCategory;
  description: string;
  priority: Priority;
  status: ComplaintState;
  staff_id: string | null;
  resolution: string | null;
  version: number;
  created_at: Date;
  updated_at: Date;
}

export interface UpdateRow {
  id: string;
  society_id: string;
  complaint_id: string;
  actor_id: string;
  kind: UpdateKind;
  body: string;
  created_at: Date;
}

export interface NoticeRow {
  id: string;
  society_id: string;
  author_id: string;
  title: string;
  body: string;
  category: NoticeCategory;
  audience: NoticeAudience;
  version: number;
  created_at: Date;
  published_at: Date | null;
}

export interface TargetRow {
  society_id: string;
  notice_id: string;
  block_id: string;
}

export interface ReceiptRow {
  society_id: string;
  notice_id: string;
  user_id: string;
  version: number;
  read_at: Date;
}

export interface FileRow {
  id: string;
  society_id: string;
  complaint_id: string | null;
  notice_id: string | null;
  filename: string;
  mime: string;
  content: Buffer;
}

const TINY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);
const TINY_PDF = Buffer.from(
  "%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n",
  "latin1",
);

async function insertOne<T extends QueryResultRow>(
  db: Queryable,
  sql: string,
  params: unknown[],
): Promise<T> {
  const result = await db.query<T>(sql, params);
  return result.rows[0]!;
}

async function insertMany<T extends QueryResultRow>(
  db: Queryable,
  table: string,
  columns: string[],
  rows: unknown[][],
  suffix = "",
): Promise<T[]> {
  if (rows.length === 0) return [];
  const output: T[] = [];
  const chunkSize = 100;
  for (let start = 0; start < rows.length; start += chunkSize) {
    const chunk = rows.slice(start, start + chunkSize);
    const params: unknown[] = [];
    const tuples = chunk.map((row) => {
      const placeholders = row.map((value) => {
        params.push(value);
        return `$${params.length}`;
      });
      return `(${placeholders.join(", ")})`;
    });
    const sql = `INSERT INTO ${table} (${columns.join(", ")}) VALUES ${tuples.join(", ")} ${suffix} RETURNING *`;
    const result = await db.query<T>(sql, params);
    output.push(...result.rows);
  }
  return output;
}

/** Create a society with sensible defaults. */
export async function createSociety(
  db: Queryable,
  overrides: {
    id?: string;
    name?: string;
    address?: string;
    timezone?: string;
    version?: number;
  } = {},
): Promise<SocietyRow> {
  const id = overrides.id ?? randomUUID();
  return insertOne<SocietyRow>(
    db,
    "INSERT INTO societies (id, name, address, timezone, version) VALUES ($1, $2, $3, $4, $5) RETURNING *",
    [
      id,
      overrides.name ?? `Test Society ${id.slice(0, 8)}`,
      overrides.address ?? "1 Test Street, Bengaluru 560001",
      overrides.timezone ?? "Asia/Kolkata",
      overrides.version ?? 1,
    ],
  );
}

/** Create a block inside an existing society. */
export async function createBlock(
  db: Queryable,
  overrides: { societyId: string; id?: string; name?: string },
): Promise<BlockRow> {
  const id = overrides.id ?? randomUUID();
  return insertOne<BlockRow>(
    db,
    "INSERT INTO blocks (id, society_id, name) VALUES ($1, $2, $3) RETURNING *",
    [id, overrides.societyId, overrides.name ?? `Block ${id.slice(0, 4)}`],
  );
}

/** Create a flat inside an existing block. */
export async function createFlat(
  db: Queryable,
  overrides: { societyId: string; blockId: string; id?: string; label?: string },
): Promise<FlatRow> {
  const id = overrides.id ?? randomUUID();
  return insertOne<FlatRow>(
    db,
    "INSERT INTO flats (id, society_id, block_id, label) VALUES ($1, $2, $3, $4) RETURNING *",
    [id, overrides.societyId, overrides.blockId, overrides.label ?? `Flat ${id.slice(0, 4)}`],
  );
}

/** Create a user. Residents require a flatId; admin/security must not have one. */
export async function createUser(
  db: Queryable,
  overrides: {
    societyId: string;
    id?: string;
    name?: string;
    email?: string;
    passwordHash?: string;
    role?: Role;
    occupancyStart?: Date;
    flatId?: string | null;
    active?: boolean;
    version?: number;
  },
): Promise<UserRow> {
  const id = overrides.id ?? randomUUID();
  const role = overrides.role ?? "resident";
  const flatId = overrides.flatId ?? null;
  if (role === "resident" && flatId === null) {
    throw new Error("createUser: resident users require flatId");
  }
  if (role !== "resident" && flatId !== null) {
    throw new Error("createUser: admin and security users must not have flatId");
  }
  const passwordHash = overrides.passwordHash ?? (await hashDemoPassword());
  return insertOne<UserRow>(
    db,
    `INSERT INTO users (id, society_id, name, email, password_hash, role, occupancy_start, flat_id, active, version)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING *`,
    [
      id,
      overrides.societyId,
      overrides.name ?? `Test User ${id.slice(0, 4)}`,
      overrides.email ?? `user-${id}@example.test`,
      passwordHash,
      role,
      overrides.occupancyStart ?? new Date(),
      flatId,
      overrides.active ?? true,
      overrides.version ?? 1,
    ],
  );
}

/** Create a staff directory entry. */
export async function createStaff(
  db: Queryable,
  overrides: { societyId: string; id?: string; name?: string; trade?: string; active?: boolean },
): Promise<StaffRow> {
  const id = overrides.id ?? randomUUID();
  return insertOne<StaffRow>(
    db,
    "INSERT INTO staff (id, society_id, name, trade, active) VALUES ($1, $2, $3, $4, $5) RETURNING *",
    [
      id,
      overrides.societyId,
      overrides.name ?? `Test Staff ${id.slice(0, 4)}`,
      overrides.trade ?? "plumbing",
      overrides.active ?? true,
    ],
  );
}

export interface CreateVisitOverrides {
  societyId: string;
  flatId: string;
  createdBy: string;
  id?: string;
  visitorName?: string;
  mobile?: string;
  purpose?: string;
  source?: VisitSource;
  status?: VisitState;
  createdAt?: Date;
  expectedAt?: Date;
  expiresAt?: Date;
  decidedBy?: string | null;
  decidedAt?: Date | null;
  enteredAt?: Date | null;
  exitedAt?: Date | null;
  version?: number;
}

interface VisitFields {
  id: string;
  societyId: string;
  flatId: string;
  createdBy: string;
  visitorName: string;
  mobile: string;
  purpose: string;
  source: VisitSource;
  status: VisitState;
  createdAt: Date;
  expectedAt: Date;
  expiresAt: Date;
  decidedBy: string | null;
  decidedAt: Date | null;
  enteredAt: Date | null;
  exitedAt: Date | null;
  version: number;
}

const VISIT_COLUMNS = [
  "id",
  "society_id",
  "flat_id",
  "created_by",
  "visitor_name",
  "mobile",
  "purpose",
  "source",
  "status",
  "created_at",
  "expected_at",
  "expires_at",
  "decided_by",
  "decided_at",
  "entered_at",
  "exited_at",
  "version",
];

function buildVisitFields(overrides: CreateVisitOverrides): VisitFields {
  const id = overrides.id ?? randomUUID();
  const source = overrides.source ?? "walk_in";
  const status = overrides.status ?? "pending";
  const createdAt = overrides.createdAt ?? new Date();
  const expectedAt = overrides.expectedAt ?? createdAt;
  const windowMs = source === "invite" ? 2 * 3_600_000 : 10 * 60_000;
  const expiresAt = overrides.expiresAt ?? new Date(expectedAt.getTime() + windowMs);
  const needsDecision = status !== "pending" && status !== "expired";
  const decidedBy =
    overrides.decidedBy !== undefined
      ? overrides.decidedBy
      : needsDecision
        ? overrides.createdBy
        : null;
  let decidedAt: Date | null;
  if (overrides.decidedAt !== undefined) {
    decidedAt = overrides.decidedAt;
  } else if (decidedBy === null) {
    decidedAt = null;
  } else if (status === "inside") {
    decidedAt = new Date(createdAt.getTime() - 5 * 60_000);
  } else if (status === "exited") {
    decidedAt = new Date(createdAt.getTime() - 10 * 60_000);
  } else {
    decidedAt = createdAt;
  }
  let enteredAt: Date | null;
  if (overrides.enteredAt !== undefined) {
    enteredAt = overrides.enteredAt;
  } else if (status === "inside") {
    enteredAt = createdAt;
  } else if (status === "exited") {
    enteredAt = new Date(createdAt.getTime() - 5 * 60_000);
  } else {
    enteredAt = null;
  }
  const exitedAt =
    overrides.exitedAt !== undefined ? overrides.exitedAt : status === "exited" ? createdAt : null;
  return {
    id,
    societyId: overrides.societyId,
    flatId: overrides.flatId,
    createdBy: overrides.createdBy,
    visitorName: overrides.visitorName ?? "Test Visitor",
    mobile: overrides.mobile ?? "+919900000001",
    purpose: overrides.purpose ?? "Test visit",
    source,
    status,
    createdAt,
    expectedAt,
    expiresAt,
    decidedBy,
    decidedAt,
    enteredAt,
    exitedAt,
    version: overrides.version ?? 1,
  };
}

function visitValues(visit: VisitFields): unknown[] {
  return [
    visit.id,
    visit.societyId,
    visit.flatId,
    visit.createdBy,
    visit.visitorName,
    visit.mobile,
    visit.purpose,
    visit.source,
    visit.status,
    visit.createdAt,
    visit.expectedAt,
    visit.expiresAt,
    visit.decidedBy,
    visit.decidedAt,
    visit.enteredAt,
    visit.exitedAt,
    visit.version,
  ];
}

/** Create a visit whose timestamps and decision fields satisfy every DB check for its status. */
export async function createVisit(
  db: Queryable,
  overrides: CreateVisitOverrides,
): Promise<VisitRow> {
  const fields = buildVisitFields(overrides);
  return insertOne<VisitRow>(
    db,
    `INSERT INTO visits (${VISIT_COLUMNS.join(", ")}) VALUES (${VISIT_COLUMNS.map((_, index) => `$${index + 1}`).join(", ")}) RETURNING *`,
    visitValues(fields),
  );
}

/** Create many visits for pagination tests. Pass `equalTimestamps: true` (or `stepMs: 0`) to test tie-breaks. */
export async function createManyVisits(
  db: Queryable,
  input: {
    count: number;
    societyId: string;
    flatId: string;
    createdBy: string;
    start?: Date;
    stepMs?: number;
    equalTimestamps?: boolean;
    status?: VisitState;
    source?: VisitSource;
    visitorNamePrefix?: string;
    purpose?: string;
  },
): Promise<VisitRow[]> {
  const start = input.start ?? new Date();
  const stepMs = input.equalTimestamps ? 0 : (input.stepMs ?? 60_000);
  const rows: VisitFields[] = [];
  for (let index = 0; index < input.count; index += 1) {
    const at = new Date(start.getTime() + index * stepMs);
    rows.push(
      buildVisitFields({
        id: randomUUID(),
        societyId: input.societyId,
        flatId: input.flatId,
        createdBy: input.createdBy,
        visitorName: `${input.visitorNamePrefix ?? "Pagination Visitor"} ${index + 1}`,
        mobile: `+9198${String(index + 1).padStart(8, "0")}`,
        purpose: input.purpose ?? "Pagination fixture visit",
        source: input.source ?? "invite",
        status: input.status ?? "approved",
        createdAt: at,
        expectedAt: at,
      }),
    );
  }
  return insertMany<VisitRow>(db, "visits", VISIT_COLUMNS, rows.map(visitValues));
}

export interface CreateComplaintOverrides {
  societyId: string;
  authorId: string;
  flatId: string;
  id?: string;
  category?: ComplaintCategory;
  description?: string;
  priority?: Priority;
  status?: ComplaintState;
  staffId?: string | null;
  resolution?: string | null;
  version?: number;
  createdAt?: Date;
  updatedAt?: Date;
}

/** Create a complaint plus its initial `created` timeline update. */
export async function createComplaint(
  db: Queryable,
  overrides: CreateComplaintOverrides,
): Promise<ComplaintRow> {
  const id = overrides.id ?? randomUUID();
  const status = overrides.status ?? "open";
  const staffId = overrides.staffId ?? null;
  const resolution = overrides.resolution ?? null;
  if (status === "open" && staffId !== null) {
    throw new Error("createComplaint: open complaints cannot have staffId");
  }
  if (status !== "open" && staffId === null) {
    throw new Error(
      "createComplaint: assigned/in_progress/resolved/closed complaints require staffId",
    );
  }
  if ((status === "resolved" || status === "closed") && resolution === null) {
    throw new Error("createComplaint: resolved/closed complaints require a resolution");
  }
  if (
    (status === "open" || status === "assigned" || status === "in_progress") &&
    resolution !== null
  ) {
    throw new Error("createComplaint: resolution is only allowed for resolved/closed complaints");
  }
  const createdAt = overrides.createdAt ?? new Date();
  const complaint = await insertOne<ComplaintRow>(
    db,
    `INSERT INTO complaints (id, society_id, author_id, flat_id, category, description, priority, status,
       staff_id, resolution, version, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13) RETURNING *`,
    [
      id,
      overrides.societyId,
      overrides.authorId,
      overrides.flatId,
      overrides.category ?? "plumbing",
      overrides.description ?? "Test complaint description.",
      overrides.priority ?? "normal",
      status,
      staffId,
      resolution,
      overrides.version ?? 1,
      createdAt,
      overrides.updatedAt ?? createdAt,
    ],
  );
  await db.query(
    `INSERT INTO updates (id, society_id, complaint_id, actor_id, kind, body, created_at)
     VALUES ($1, $2, $3, $4, 'created', $5, $6)`,
    [
      randomUUID(),
      overrides.societyId,
      complaint.id,
      overrides.authorId,
      "Complaint created.",
      createdAt,
    ],
  );
  return complaint;
}

/** Create many open complaints with initial timeline rows for pagination tests. */
export async function createManyComplaints(
  db: Queryable,
  input: {
    count: number;
    societyId: string;
    authorId: string;
    flatId: string;
    start?: Date;
    stepMs?: number;
    equalTimestamps?: boolean;
    category?: ComplaintCategory;
    priority?: Priority;
    descriptionPrefix?: string;
  },
): Promise<ComplaintRow[]> {
  const start = input.start ?? new Date();
  const stepMs = input.equalTimestamps ? 0 : (input.stepMs ?? 60_000);
  const complaintRows: unknown[][] = [];
  const updateRows: unknown[][] = [];
  for (let index = 0; index < input.count; index += 1) {
    const id = randomUUID();
    const at = new Date(start.getTime() + index * stepMs);
    complaintRows.push([
      id,
      input.societyId,
      input.authorId,
      input.flatId,
      input.category ?? "plumbing",
      `${input.descriptionPrefix ?? "Pagination complaint"} ${index + 1}: fixture for pagination tests.`,
      input.priority ?? "normal",
      "open",
      null,
      null,
      1,
      at,
      at,
    ]);
    updateRows.push([
      randomUUID(),
      input.societyId,
      id,
      input.authorId,
      "created",
      "Complaint created.",
      at,
    ]);
  }
  const complaints = await insertMany<ComplaintRow>(
    db,
    "complaints",
    [
      "id",
      "society_id",
      "author_id",
      "flat_id",
      "category",
      "description",
      "priority",
      "status",
      "staff_id",
      "resolution",
      "version",
      "created_at",
      "updated_at",
    ],
    complaintRows,
  );
  await insertMany<UpdateRow>(
    db,
    "updates",
    ["id", "society_id", "complaint_id", "actor_id", "kind", "body", "created_at"],
    updateRows,
  );
  return complaints;
}

/** Append a timeline update to a complaint. */
export async function createUpdate(
  db: Queryable,
  overrides: {
    societyId: string;
    complaintId: string;
    actorId: string;
    id?: string;
    kind?: UpdateKind;
    body?: string;
    createdAt?: Date;
  },
): Promise<UpdateRow> {
  const id = overrides.id ?? randomUUID();
  return insertOne<UpdateRow>(
    db,
    `INSERT INTO updates (id, society_id, complaint_id, actor_id, kind, body, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
    [
      id,
      overrides.societyId,
      overrides.complaintId,
      overrides.actorId,
      overrides.kind ?? "comment",
      overrides.body ?? "Test update.",
      overrides.createdAt ?? new Date(),
    ],
  );
}

/** Create a notice draft by default; pass `publishedAt` to publish it. */
export async function createNotice(
  db: Queryable,
  overrides: {
    societyId: string;
    authorId: string;
    id?: string;
    title?: string;
    body?: string;
    category?: NoticeCategory;
    audience?: NoticeAudience;
    version?: number;
    createdAt?: Date;
    publishedAt?: Date | null;
  },
): Promise<NoticeRow> {
  const id = overrides.id ?? randomUUID();
  return insertOne<NoticeRow>(
    db,
    `INSERT INTO notices (id, society_id, author_id, title, body, category, audience, version, created_at, published_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING *`,
    [
      id,
      overrides.societyId,
      overrides.authorId,
      overrides.title ?? `Test notice ${id.slice(0, 4)}`,
      overrides.body ?? "Test notice body content.",
      overrides.category ?? "general",
      overrides.audience ?? "all",
      overrides.version ?? 1,
      overrides.createdAt ?? new Date(),
      overrides.publishedAt ?? null,
    ],
  );
}

/** Add a block target to a notice. */
export async function createTarget(
  db: Queryable,
  overrides: { societyId: string; noticeId: string; blockId: string },
): Promise<TargetRow> {
  return insertOne<TargetRow>(
    db,
    "INSERT INTO targets (society_id, notice_id, block_id) VALUES ($1, $2, $3) RETURNING *",
    [overrides.societyId, overrides.noticeId, overrides.blockId],
  );
}

/** Record a notice read receipt for a user at a specific version. */
export async function createReceipt(
  db: Queryable,
  overrides: {
    societyId: string;
    noticeId: string;
    userId: string;
    version?: number;
    readAt?: Date;
  },
): Promise<ReceiptRow> {
  return insertOne<ReceiptRow>(
    db,
    `INSERT INTO receipts (society_id, notice_id, user_id, version, read_at)
     VALUES ($1, $2, $3, $4, $5) RETURNING *`,
    [
      overrides.societyId,
      overrides.noticeId,
      overrides.userId,
      overrides.version ?? 1,
      overrides.readAt ?? new Date(),
    ],
  );
}

/** Attach a file to exactly one complaint or notice. Defaults to a tiny valid PNG/PDF. */
export async function createFile(
  db: Queryable,
  overrides: {
    societyId: string;
    complaintId?: string | null;
    noticeId?: string | null;
    id?: string;
    filename?: string;
    mime?: string;
    content?: Buffer;
  },
): Promise<FileRow> {
  const id = overrides.id ?? randomUUID();
  const hasComplaint = Boolean(overrides.complaintId);
  const hasNotice = Boolean(overrides.noticeId);
  if (hasComplaint === hasNotice) {
    throw new Error("createFile: provide exactly one of complaintId or noticeId");
  }
  const filename = overrides.filename ?? (hasComplaint ? "photo.png" : "document.pdf");
  const mime = overrides.mime ?? (hasComplaint ? "image/png" : "application/pdf");
  const content = overrides.content ?? (hasComplaint ? TINY_PNG : TINY_PDF);
  return insertOne<FileRow>(
    db,
    `INSERT INTO files (id, society_id, complaint_id, notice_id, filename, mime, content)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
    [
      id,
      overrides.societyId,
      overrides.complaintId ?? null,
      overrides.noticeId ?? null,
      filename,
      mime,
      content,
    ],
  );
}
