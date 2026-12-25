import { getBoolEnv, getDatabaseUrl, loadEnvFiles } from "./env";
import { createDbPool } from "./pool";
import { seedDatabase } from "./seed";

type CountRow = {
  societies: number;
  blocks: number;
  flats: number;
  users: number;
  staff: number;
  visits: number;
  complaints: number;
  updates: number;
  notices: number;
  targets: number;
  receipts: number;
  files: number;
  audit: number;
  sessions: number;
  retries: number;
};

async function main(): Promise<void> {
  loadEnvFiles();
  if (process.env.NODE_ENV === "production") {
    throw new Error("Refusing to seed demo data while NODE_ENV=production.");
  }
  if (!getBoolEnv("DEMO_SEED", false)) {
    throw new Error("Refusing to seed: set DEMO_SEED=true for a local/demo database.");
  }
  const pool = createDbPool(getDatabaseUrl());
  try {
    const { inserted, now } = await seedDatabase(pool);
    const counts = await pool.query<CountRow>(
      `SELECT
         (SELECT count(*) FROM societies)::int AS societies,
         (SELECT count(*) FROM blocks)::int AS blocks,
         (SELECT count(*) FROM flats)::int AS flats,
         (SELECT count(*) FROM users)::int AS users,
         (SELECT count(*) FROM staff)::int AS staff,
         (SELECT count(*) FROM visits)::int AS visits,
         (SELECT count(*) FROM complaints)::int AS complaints,
         (SELECT count(*) FROM updates)::int AS updates,
         (SELECT count(*) FROM notices)::int AS notices,
         (SELECT count(*) FROM targets)::int AS targets,
         (SELECT count(*) FROM receipts)::int AS receipts,
         (SELECT count(*) FROM files)::int AS files,
         (SELECT count(*) FROM audit)::int AS audit,
         (SELECT count(*) FROM sessions)::int AS sessions,
         (SELECT count(*) FROM retries)::int AS retries`,
    );
    console.log(`Seed ${inserted ? "inserted" : "already present"} (now=${now.toISOString()}).`);
    console.log(JSON.stringify(counts.rows[0]));
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`Seed failed: ${message}`);
  process.exitCode = 1;
});
