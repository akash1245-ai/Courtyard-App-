import { randomUUID } from "node:crypto";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { createApp } from "../../../apps/api/src/app";
import { ManualClock } from "../../../apps/api/src/platform/clock";
import { getDatabaseUrl, getTestDatabaseUrl } from "../../../packages/db/src/env";
import { migrateDatabase } from "../../../packages/db/src/migrate";
import { createDbPool } from "../../../packages/db/src/pool";
import { DEMO_PASSWORD, SEED, seedDatabase } from "../../../packages/db/src/seed";

const origin = "http://courtyard.test";
const clock = new ManualClock();
let pool: ReturnType<typeof createDbPool>;
let app: ReturnType<typeof createApp>;

beforeAll(async () => {
  const dbUrl = getTestDatabaseUrl();
  const dbName = new URL(dbUrl).pathname.replace(/^\//, "");
  const primary = new URL(getDatabaseUrl()).pathname.replace(/^\//, "");
  if (!dbName.endsWith("_test") || dbName === primary) {
    throw new Error("Permission tests require the isolated *_test database.");
  }
  pool = createDbPool(dbUrl);
  await migrateDatabase(dbUrl);
  await seedDatabase(pool, { now: clock.now() });
  app = createApp({
    pool,
    clock,
    config: { databaseUrl: dbUrl, appOrigin: origin, cookieSecure: false, testClockEnabled: false },
  });
});

afterAll(async () => {
  await pool.end();
});

async function login(email: string) {
  const agent = request.agent(app);
  const response = await agent
    .post("/api/v1/login")
    .set("Origin", origin)
    .send({ email, password: DEMO_PASSWORD })
    .expect(200);
  return {
    agent,
    csrf: response.body.csrf as string,
    headers: { Origin: origin, "X-CSRF-Token": response.body.csrf as string },
  };
}

describe("tenant and role scoping", () => {
  test("anonymous request gets a problem envelope with a request id", async () => {
    const response = await request(app).get("/api/v1/me").expect(401);
    expect(response.body).toMatchObject({ code: "AUTH_REQUIRED", message: expect.any(String) });
    expect(response.body.requestId).toBe(response.headers["x-request-id"]);
  });

  test("writing from an unexpected origin is rejected, including login", async () => {
    const response = await request(app)
      .post("/api/v1/login")
      .set("Origin", "http://evil.example")
      .send({ email: SEED.users.mira.email, password: DEMO_PASSWORD })
      .expect(403);
    expect(response.body.code).toBe("ORIGIN_MISMATCH");
  });

  test("resident cannot open another resident's complaint, admin routes, or draft notices", async () => {
    const mira = await login(SEED.users.mira.email);
    await mira.agent.get(`/api/v1/complaints/${SEED.complaints.balconyTap.id}`).expect(404);
    await mira.agent.get("/api/v1/residents").expect(403);
    await mira.agent.get(`/api/v1/notices/${SEED.notices.draftHoli.id}`).expect(404);
    await mira.agent.get(`/api/v1/notices/${SEED.notices.blockBEvening.id}`).expect(404);
    await mira.agent.get(`/api/v1/notices/${SEED.notices.liftService.id}`).expect(200);
    const missingCsrf = await mira.agent
      .post("/api/v1/visits/invites")
      .set("Origin", origin)
      .set("Idempotency-Key", randomUUID())
      .send({
        visitorName: "Test",
        mobile: "+919876501111",
        purpose: "Visit",
        expectedAt: clock.now().toISOString(),
      })
      .expect(403);
    expect(missingCsrf.body.code).toBe("CSRF_INVALID");
  });

  test("security cannot use complaint routes", async () => {
    const guard = await login(SEED.users.gate.email);
    await guard.agent.get("/api/v1/complaints").expect(403);
  });

  test("extra JSON fields are rejected rather than trusted", async () => {
    const guard = await login(SEED.users.gate.email);
    const response = await guard.agent
      .post("/api/v1/visits/walk-ins")
      .set({ ...guard.headers, "Idempotency-Key": randomUUID() })
      .send({
        visitorName: "Scoped Guest",
        mobile: "+919876502222",
        purpose: "Delivery",
        flatId: SEED.flats.a402.id,
        societyId: SEED.societies.hillpark.id,
      })
      .expect(422);
    expect(response.body.code).toBe("VALIDATION_FAILED");
  });

  test("Hillpark admin cannot read Lakeview objects or use Lakeview file ids", async () => {
    const hillAdmin = await login(SEED.users.otherAdmin.email);
    await hillAdmin.agent.get(`/api/v1/visits/${SEED.visits.devPatel.id}`).expect(404);
    await hillAdmin.agent.get(`/api/v1/files/${SEED.files.complaintPhoto.id}`).expect(404);
    const residents = await hillAdmin.agent.get("/api/v1/residents").expect(200);
    const ids = residents.body.items.map((item: { id: string }) => item.id);
    expect(ids).not.toContain(SEED.users.mira.id);
    expect(ids).toContain(SEED.users.other.id);
  });
});
