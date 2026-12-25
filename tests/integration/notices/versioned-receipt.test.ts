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

type Notice = components["schemas"]["Notice"];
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
    throw new Error("Notice integration tests require a separate database ending in _test.");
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

// N01: an explicit receipt applies to the published version, not subsequent edits.
test("publishes a block notice, records the resident's receipt, and shows the edit as unread", async () => {
  const admin = await signIn(SEED.users.admin);
  const resident = await signIn(SEED.users.mira);
  const submissionId = randomUUID();
  const title = `Block A elevator service ${submissionId}`;
  const blockId = SEED.blocks.lakeviewA.id;
  const initialBody = "The elevator will be serviced from 10 am to noon.";
  const editedBody = "The elevator will be serviced from 11 am to 1 pm.";

  const draft: Notice = (
    await admin.agent
      .post("/api/v1/notices")
      .set({ ...admin.headers, "Idempotency-Key": submissionId })
      .field("title", title)
      .field("body", initialBody)
      .field("category", "maintenance")
      .field("audience", "blocks")
      .field("blockIds", blockId)
      .expect(200)
  ).body;
  expect(draft).toMatchObject({
    title,
    body: initialBody,
    audience: "blocks",
    blockIds: [blockId],
  });
  expect(draft.publishedAt).toBeUndefined();
  const path = `/api/v1/notices/${draft.id}`;

  clock.advance(1_000);
  const publishedAt = clock.now().toISOString();
  const published: Notice = (
    await admin.agent
      .post(`${path}/publish`)
      .set(admin.headers)
      .send({ version: draft.version })
      .expect(200)
  ).body;
  expect(published).toMatchObject({ id: draft.id, version: draft.version + 1, publishedAt });

  const firstView = await resident.agent.get(path).expect(200);
  expect(firstView.body).toMatchObject({
    id: draft.id,
    body: initialBody,
    blockIds: [blockId],
    version: published.version,
    read: false,
  });
  clock.advance(1_000);
  const receipt = await resident.agent
    .put(`${path}/read`)
    .set(resident.headers)
    .send({ version: published.version })
    .expect(200);
  expect(receipt.body).toMatchObject({ id: draft.id, version: published.version, read: true });
  const readView = await resident.agent.get(path).expect(200);
  expect(readView.body).toMatchObject({ id: draft.id, version: published.version, read: true });

  clock.advance(1_000);
  const edited: Notice = (
    await admin.agent
      .put(path)
      .set(admin.headers)
      .field("version", String(published.version))
      .field("title", title)
      .field("body", editedBody)
      .field("category", "maintenance")
      .field("audience", "blocks")
      .field("blockIds", blockId)
      .expect(200)
  ).body;
  expect(edited).toMatchObject({
    id: draft.id,
    body: editedBody,
    publishedAt,
    version: published.version + 1,
  });
  const updatedView = await resident.agent.get(path).expect(200);
  expect(updatedView.body).toMatchObject({
    id: draft.id,
    body: editedBody,
    blockIds: [blockId],
    publishedAt,
    version: edited.version,
    read: false,
  });

  const stored = await pool.query(
    "SELECT version FROM receipts WHERE notice_id = $1 AND user_id = $2",
    [draft.id, SEED.users.mira.id],
  );
  expect(stored.rows).toEqual([{ version: published.version }]);
});
