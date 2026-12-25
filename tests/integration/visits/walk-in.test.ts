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

type Session = components["schemas"]["Session"];
type Visit = components["schemas"]["Visit"];
type VisitPage = components["schemas"]["VisitPage"];

const origin = "http://courtyard.test";
const visitsPath = "/api/v1/visits";
const clock = new ManualClock();
let app: ReturnType<typeof createApp>;
let pool: ReturnType<typeof createDbPool> | undefined;

beforeAll(async () => {
  const databaseUrl = getTestDatabaseUrl();
  const databaseName = decodeURIComponent(new URL(databaseUrl).pathname.slice(1));
  const primaryName = decodeURIComponent(new URL(getDatabaseUrl()).pathname.slice(1));
  if (!databaseName.endsWith("_test") || databaseName === primaryName) {
    throw new Error(
      "Visit integration tests require a separate PostgreSQL database ending in _test.",
    );
  }

  const testPool = createDbPool(databaseUrl);
  pool = testPool;
  const database = await testPool.query<{ name: string }>("SELECT current_database() AS name");
  if (database.rows[0]?.name !== databaseName) {
    throw new Error("Connected database does not match the isolated test database in the URL.");
  }

  await migrateDatabase(databaseUrl);
  await seedDatabase(testPool, { now: clock.now() });
  app = createApp({
    pool: testPool,
    clock,
    config: { databaseUrl, appOrigin: origin, cookieSecure: false, testClockEnabled: false },
  });
});

afterAll(async () => {
  await pool?.end();
});

async function signIn(user: typeof SEED.users.gate | typeof SEED.users.mira) {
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

// V02: a guard and the destination household see the same walk-in lifecycle.
test("a resident approves the guard's walk-in and sees its recorded entry and exit", async () => {
  const guard = await signIn(SEED.users.gate);
  const resident = await signIn(SEED.users.mira);
  const submissionId = randomUUID();
  const flatId = SEED.flats.a402.id;
  const visitorName = `Walk-in visitor ${submissionId}`;

  const created: Visit = (
    await guard.agent
      .post(`${visitsPath}/walk-ins`)
      .set({ ...guard.headers, "Idempotency-Key": submissionId })
      .send({ flatId, visitorName, mobile: "+919876501999", purpose: "Parcel delivery" })
      .expect(200)
  ).body;
  expect(created).toMatchObject({ flatId, visitorName, source: "walk_in", status: "pending" });
  const visitPath = `${visitsPath}/${created.id}`;

  const pendingPage: VisitPage = (
    await resident.agent.get(visitsPath).query({ status: "pending" }).expect(200)
  ).body;
  const pending = pendingPage.items.find((visit) => visit.id === created.id);
  expect(pending).toMatchObject({
    flatId,
    visitorName,
    status: "pending",
    version: created.version,
  });
  expect(pendingPage.items.every((visit) => visit.flatId === flatId)).toBe(true);

  clock.advance(60_000);
  const decidedAt = clock.now().toISOString();
  await resident.agent
    .post(`${visitPath}/approve`)
    .set(resident.headers)
    .send({ version: created.version })
    .expect(200);

  const approved: Visit = (await guard.agent.get(visitPath).expect(200)).body;
  expect(approved).toMatchObject({
    id: created.id,
    status: "approved",
    version: created.version + 1,
    decidedAt,
  });

  clock.advance(60_000);
  const enteredAt = clock.now();
  const inside: Visit = (
    await guard.agent
      .post(`${visitPath}/enter`)
      .set(guard.headers)
      .send({ version: approved.version })
      .expect(200)
  ).body;
  const entered = { status: "inside", enteredAt: enteredAt.toISOString() };
  expect(inside).toMatchObject({ id: created.id, version: approved.version + 1, ...entered });
  const residentInside = await resident.agent.get(visitPath).expect(200);
  expect(residentInside.body).toMatchObject({ id: created.id, ...entered });

  clock.advance(60_000);
  const exitedAt = clock.now();
  const exited = { ...entered, status: "exited", exitedAt: exitedAt.toISOString() };
  const guardExit = await guard.agent
    .post(`${visitPath}/exit`)
    .set(guard.headers)
    .send({ version: inside.version })
    .expect(200);
  expect(guardExit.body).toMatchObject({ id: created.id, version: inside.version + 1, ...exited });
  const residentExit = await resident.agent.get(visitPath).expect(200);
  expect(residentExit.body).toMatchObject({ id: created.id, ...exited });

  if (!pool) throw new Error("The isolated test database was not initialized.");
  const stored = await pool.query<{
    status: string;
    entered_at: Date;
    exited_at: Date;
  }>("SELECT status, entered_at, exited_at FROM visits WHERE id = $1", [created.id]);
  expect(stored.rows).toEqual([{ status: "exited", entered_at: enteredAt, exited_at: exitedAt }]);
});
