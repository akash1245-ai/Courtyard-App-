import { randomUUID } from "node:crypto";
import request from "supertest";
import { afterAll, beforeAll, expect, test } from "vitest";
import { createApp } from "../../../apps/api/src/app";
import { ManualClock } from "../../../apps/api/src/platform/clock";
import type { components } from "../../../packages/contracts/src/api";
import { getDatabaseUrl, getTestDatabaseUrl } from "../../../packages/db/src/env";
import { migrateDatabase } from "../../../packages/db/src/migrate";
import { createDbPool } from "../../../packages/db/src/pool";
import { DEMO_PASSWORD, SEED, seedDatabase } from "../../../packages/db/src/seed";

type Complaint = components["schemas"]["Complaint"];
type Session = components["schemas"]["Session"];

const origin = "http://courtyard.test";
const clock = new ManualClock();
let app: ReturnType<typeof createApp>;
let pool: ReturnType<typeof createDbPool>;

beforeAll(async () => {
  const databaseUrl = getTestDatabaseUrl();
  const name = decodeURIComponent(new URL(databaseUrl).pathname.slice(1));
  const primaryName = decodeURIComponent(new URL(getDatabaseUrl()).pathname.slice(1));
  if (!name.endsWith("_test") || name === primaryName) {
    throw new Error("Complaint integration tests require a separate database ending in _test.");
  }

  pool = createDbPool(databaseUrl);
  const database = await pool.query<{ name: string }>("SELECT current_database() AS name");
  if (database.rows[0]?.name !== name) {
    throw new Error("Connected database does not match the isolated test database in the URL.");
  }
  await migrateDatabase(databaseUrl);
  await seedDatabase(pool, { now: clock.now() });
  app = createApp({
    pool,
    clock,
    config: { databaseUrl, appOrigin: origin, cookieSecure: false, testClockEnabled: false },
  });
});

afterAll(async () => {
  await pool?.end();
});

async function signIn(user: typeof SEED.users.admin | typeof SEED.users.mira) {
  const agent = request.agent(app);
  const response = await agent
    .post("/api/v1/login")
    .set("Origin", origin)
    .send({ email: user.email, password: DEMO_PASSWORD })
    .expect(200);
  const session: Session = response.body;
  expect(session.user).toMatchObject({ id: user.id, role: user.role });
  expect(session.csrf).toEqual(expect.any(String));
  expect(session.csrf).not.toBe("");
  return { agent, headers: { Origin: origin, "X-CSRF-Token": session.csrf } };
}

// C01: reload the closed complaint and download its photo as the reporting resident.
test("persists a complaint from submission through closure and resident feedback", async () => {
  const resident = await signIn(SEED.users.mira);
  const admin = await signIn(SEED.users.admin);
  const submissionId = randomUUID();
  const description = `Water is dripping under the kitchen sink. Reference ${submissionId}.`;
  const staff = SEED.staff.samRoy;
  const resolution = "Replaced the worn washer and verified the connection stays dry.";
  const feedback = "The cabinet is dry and the sink works again.";
  const filename = "sink-photo.png";
  const fixture = await pool.query<{ content: Buffer }>("SELECT content FROM files WHERE id = $1", [
    SEED.files.complaintPhoto.id,
  ]);
  const photo = fixture.rows[0]?.content;
  if (!photo) throw new Error("The seeded complaint photo is missing.");

  const created: Complaint = (
    await resident.agent
      .post("/api/v1/complaints")
      .set({ ...resident.headers, "Idempotency-Key": submissionId })
      .field("category", "plumbing")
      .field("description", description)
      .attach("image", photo, { filename, contentType: "image/png" })
      .expect(200)
  ).body;
  expect(created).toMatchObject({
    authorId: SEED.users.mira.id,
    category: "plumbing",
    description,
    status: "open",
  });

  const path = `/api/v1/complaints/${created.id}`;
  clock.advance(1_000);
  const assigned: Complaint = (
    await admin.agent
      .post(`${path}/assign`)
      .set(admin.headers)
      .send({ version: created.version, staffId: staff.id })
      .expect(200)
  ).body;
  expect(assigned).toMatchObject({ status: "assigned", staffId: staff.id, assignee: staff.name });

  async function setStatus(
    version: number,
    status: "in_progress" | "resolved" | "closed",
    resolutionText?: string,
  ): Promise<Complaint> {
    clock.advance(1_000);
    const response = await admin.agent
      .post(`${path}/status`)
      .set(admin.headers)
      .send({ version, status, ...(resolutionText ? { resolution: resolutionText } : {}) })
      .expect(200);
    expect(response.body).toMatchObject({ status, version: version + 1 });
    return response.body;
  }

  const started = await setStatus(assigned.version, "in_progress");
  const resolved = await setStatus(started.version, "resolved", resolution);
  const closed = await setStatus(resolved.version, "closed");
  clock.advance(1_000);
  await resident.agent
    .post(`${path}/comments`)
    .set(resident.headers)
    .send({ version: closed.version, kind: "feedback", body: feedback })
    .expect(200);

  const final: Complaint = (await resident.agent.get(path).expect(200)).body;
  expect(final).toMatchObject({
    id: created.id,
    status: "closed",
    staffId: staff.id,
    resolution,
    version: closed.version + 1,
  });
  expect(final.updates.map((update) => update.kind)).toEqual([
    "created",
    "assignment",
    "status",
    "status",
    "status",
    "feedback",
  ]);
  expect(final.updates.at(-1)).toMatchObject({
    body: feedback,
    actorName: SEED.users.mira.name,
  });

  const stored = await pool.query(
    `SELECT c.status, c.resolution, c.staff_id, u.body AS feedback
       FROM complaints c JOIN updates u ON u.complaint_id = c.id
      WHERE c.id = $1 AND u.kind = 'feedback' AND u.actor_id = $2`,
    [created.id, SEED.users.mira.id],
  );
  expect(stored.rows).toEqual([{ status: "closed", resolution, staff_id: staff.id, feedback }]);

  expect(final.files).toHaveLength(1);
  const file = final.files[0];
  if (!file) throw new Error("The submitted complaint photo is missing.");
  expect(file).toMatchObject({ filename, mime: "image/png" });
  const download = await resident.agent
    .get(`/api/v1/files/${file.id}`)
    .buffer(true)
    .expect(200)
    .expect("Content-Disposition", /^attachment(?:;|$)/i)
    .expect("Content-Type", "application/octet-stream")
    .expect("Cache-Control", "private, no-store");
  const bytes: Buffer = download.body;
  expect(Buffer.isBuffer(bytes)).toBe(true);
  expect(bytes.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
});
