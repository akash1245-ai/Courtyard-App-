# Courtyard runbook

## Local start, reset and tests

```sh
cp .env.example .env            # if .env is absent; edit ports if 5432/8080 are busy
docker compose up -d --wait db
pnpm db:migrate
pnpm db:seed
pnpm dev                        # web 5173, API 3000
pnpm job                        # optional expiry/cleanup worker (separate shell)
```

- Local port conflict overrides: set `PG_PORT`, and change the port in both `DATABASE_URL` and `TEST_DATABASE_URL`; set `WEB_PORT` for Compose's nginx port. In this workspace `.env` uses `PG_PORT=55433` and `WEB_PORT=18080`.
- Reset demo data (destructive, non-production): `pnpm db:reset -- --yes && pnpm db:seed`.
- Checks: `pnpm contracts:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:integration`, `pnpm test:e2e`, `pnpm build`.
- `pnpm test` runs 9 shared unit tests + 22 web unit tests. Integration tests require an already-migrated disposable PostgreSQL database ending in `_test` (they verify the database name and do not truncate). Browser tests need the API and web servers plus `PLAYWRIGHT_BASE_URL` and `TEST_DATABASE_URL`; see `playwright.config.ts`. `PLAYWRIGHT_CHROMIUM_EXECUTABLE=/usr/bin/chromium` avoids a managed browser download in this environment.
- Demo accounts use local-only password `Courtyard!Demo42`: `admin@example.test`, `gate@example.test`, `mira@example.test`, `devika@example.test`, `rohan@example.test`, plus `other@example.test` / `otheradmin@example.test` for Hillpark isolation checks.

## Operator CLI

Run through the API package (or `node apps/api/dist/cli.mjs` in the API image). Passwords are prompted with hidden input.

```sh
pnpm cli bootstrap "<society name>" "<address>" "<IANA timezone>" "<admin name>" "<admin email>" "<guard name>" "<guard email>"
pnpm cli reset-password "<email>"
```

`bootstrap` refuses production misuse of defaults per config validation; `reset-password` revokes sessions for that account (verify in `apps/api/src/cli.ts` and `modules/identity`). Full-stack Compose runs `migrate` once, then API with `NODE_ENV=production` and `DEMO_SEED=false`. The demo `courtyard` database must be seeded separately if the seeded demo accounts are wanted under Compose.

## Configuration reference

| Variable | Purpose | Default | Required in production |
|----------|---------|---------|------------------------|
| `NODE_ENV` | Runtime mode (`development`/`production`) | `development` | Yes |
| `PORT` | API listen port | `3000` | No |
| `APP_ORIGIN` | Allowed browser origin for CORS/cookies | — | Yes |
| `DATABASE_URL` | Primary PostgreSQL connection string | — | Yes |
| `TEST_DATABASE_URL` | Test database connection string | — | Yes (CI) |
| `DEMO_SEED` | Whether to load demo seed data | `true` | Must be `false` |
| `SESSION_HOURS` | Absolute session expiry in hours | `8` | No |
| `LOG_LEVEL` | pino log level | `info` | No |
| `SCAN_MODE` | Malware scanner mode (`basic`/`none`) | `basic` | Must not be `none` |
| `RETENTION_ENABLED` | Enables terminal record/audit retention purge | `false` | Only with society sign-off |
| `TEST_CLOCK_ENABLED` | Allows clock manipulation in tests | `false` | Must be `false` |
| `ALLOW_INSECURE_HTTP` | Allows loopback HTTP (local Compose only) | `false` | Must not be set in production |
| `PG_PORT` | Local PostgreSQL host port override | `5432` | No |
| `WEB_PORT` | Compose nginx web container port | `8080` | No |
| `PLAYWRIGHT_BASE_URL` | Base URL for E2E browser tests | — | Yes (E2E) |
| `PLAYWRIGHT_CHROMIUM_EXECUTABLE` | Path to Chromium binary | — | No |

## Health, monitoring and logs

- `GET /health/live` checks process liveness; `GET /health/ready` returns 200 only when the database responds and `pgmigrations` + core tables exist, otherwise 503 JSON.
- API logs are structured pino JSON with request id (`X-Request-Id`), method, query-free path, status, duration; cookies/auth headers are redacted. Search terms are never logged.
- Application job logs `visit-expiry` and retention counts with `systemActor: "scheduler"`. Sessions/retries are purged hourly by job frequency; visit expiry depends on effective read checks for correctness.
- Metrics/alerts proposed in `blueprint/delivery.md` (5xx rate, gate p95, pool waits, expiry lag) are not yet wired to a monitoring backend; see `docs/verification.md` for unverified operations checks.
- Alert on 5xx error rate >1% for 5 minutes or gate p95 >1 second for 5 minutes.

## Backup and restore (Compose PostgreSQL)

```sh
# Backup logical dump
docker compose exec -T db pg_dump -U courtyard -d courtyard -Fc > backup.dump
# Restore into an isolated database (example)
docker compose exec -T db createdb -U courtyard courtyard_restore
docker compose exec -T db pg_restore -U courtyard -d courtyard_restore --no-owner < backup.dump
```

Verify counts and private attachments (`files.content`), then point a disposable API instance at the restored URL and login. The blueprint target (daily backups, WAL archiving, RPO 15 min / RTO 2 h, quarterly restore drills) is an operational requirement for production, not yet tested here.

## Deploy, rollback and incidents

- `docker compose up -d --build --wait` runs `db`, one-shot `migrate`, `api`, `web`, `job`. Production requires HTTPS `APP_ORIGIN`, strong DB credentials, `DEMO_SEED=false`, `SCAN_MODE=basic` (or an integrated scanner), and `TEST_CLOCK_ENABLED=false`; config rejects violations. Current local Compose explicitly sets `ALLOW_INSECURE_HTTP=true` for loopback HTTP only.
- Migrations are additive SQL with advisory lock; roll back a release by redeploying the previous image (schema changes use forward fixes; restore from backup only for destructive incidents). The baseline 001 migration has no down migration, so restore-from-backup is the rollback for a fresh baseline.
- Incident response: check `/health/ready` and DB connectivity/locks; if integrity is uncertain, disable writes at the edge, tell guards to use the approved manual gate register, reconcile inside/approved visits and audit, then restore service. Expired/rejected screens cannot admit without a server-verified status; an entry failure shows "Entry unconfirmed" and must be rechecked.
- Retention: provisional policy deletes terminal visitor records after 90 days and audit after 180 days; the job stays off unless `RETENTION_ENABLED=true` and the society has approved retention rules. A fresh deploy needs that sign-off before using real resident data.

## Known gaps before production

- No approved antivirus scanner is integrated; uploads fail closed with 503 in production (`apps/api/src/modules/files/upload-validation.ts`).
- Basic local rate limiting is in-memory per API instance; use shared/edge state when scaling horizontally.
- Staff deactivation/update has no OpenAPI endpoint in v1; manage via seed/CLI/database or add a versioned endpoint after contract approval.
- WebKit, full axe/responsive, load, backup/restore and CI execution evidence are tracked in `docs/verification.md`; check there before treating a release as signed off.
