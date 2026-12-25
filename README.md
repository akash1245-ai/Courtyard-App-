# Courtyard

Courtyard is a housing society web app for visitor approvals and gate records, maintenance complaints, and society notices. This guide starts the local demo with synthetic data. As-built architecture details are in [docs/architecture.md](docs/architecture.md); operational runbook is in [docs/runbook.md](docs/runbook.md); verification results are in [docs/verification.md](docs/verification.md). The original design brief is preserved under `blueprint/` (not published to GitHub).

## Run locally on Windows

Requirements: Node.js 24 or later, pnpm 12.24.0, and Docker Desktop with its Linux engine running. Install Docker Desktop and start it before using the local database. If `pnpm` is not recognized in PowerShell, install the required version with `npm install --global pnpm@12.24.0`, then reopen PowerShell.

Run all commands from the cloned repository root: the `Courtyard-App` folder containing `package.json` and `compose.yaml`. For example:

```powershell
cd "D:\path\to\Courtyard-App"
```

### First-time setup

Install dependencies once after cloning. Then start Docker Desktop and wait for it to finish starting. `docker info` should show server details; if it reports that it cannot connect to the Docker engine, start or restart Docker Desktop before continuing.

```powershell
pnpm install --frozen-lockfile
docker info
docker compose up -d --wait db
pnpm db:migrate
```

Seed the local demo database once. Only do this when `DATABASE_URL` points to your local/demo database; never enable demo seeding for production or real resident data.

```powershell
$env:DEMO_SEED = "true"
pnpm db:seed
Remove-Item Env:DEMO_SEED
```

### Start the app

For each development session, start Docker Desktop, open PowerShell in the repository root, and run:

```powershell
docker compose up -d --wait db
pnpm dev
```

Keep the terminal running while you use the app. Press **Ctrl+C** to stop the development servers; the database container and its data remain available for the next run. You do not need to rerun migrations or seed data each time. To have Docker Desktop start with Windows, enable **Start Docker Desktop when you sign in** in Docker Desktop settings.

Open [http://localhost:5173](http://localhost:5173) (use `localhost`, not `127.0.0.1`). The API serves `/api/v1` on port `3000`; its [readiness endpoint](http://localhost:3000/health/ready) should return `{"status":"ready"}`. Use the same browser origin as `APP_ORIGIN` or sign-in writes will be rejected. Start `pnpm job` in another terminal to run expiry/cleanup.

For a production-style container build, run `pnpm build`, then `docker compose up -d --build --wait`; open the web container at `http://localhost:${WEB_PORT:-8080}`. Compose runs in production mode without demo seeding, so a fresh Compose database only has seeded accounts if `pnpm db:seed` was run against that same database.

## Demo sign-in

All seeded accounts use the local-only password `Courtyard!Demo42`.

| Role                          | Email                                                 |
| ----------------------------- | ----------------------------------------------------- |
| Guard / security              | `gate@example.test`                                   |
| Resident, Block A, flat A 402 | `mira@example.test` (flatmate: `devika@example.test`) |
| Resident, Block B, flat B 201 | `rohan@example.test`                                  |
| Administrator                 | `admin@example.test`                                  |
| Hillpark isolation accounts   | `other@example.test`, `otheradmin@example.test`       |

Use separate browser profiles or private windows for guard and resident. Record a walk-in for A 402 as the guard, approve it as the resident, then confirm entry and record exit as the guard.

## Checks

```sh
pnpm contracts:check
pnpm lint
pnpm typecheck
pnpm test              # 9 shared unit tests + 22 web unit tests
pnpm test:integration  # requires a migrated disposable *_test PostgreSQL database
pnpm db:smoke          # runs packages/db/smoke.sql against TEST_DATABASE_URL
pnpm test:e2e          # requires API/web stack + PLAYWRIGHT_BASE_URL + TEST_DATABASE_URL
pnpm build
```

Latest local result: all commands above passed; integration has 9 passing cases and Chromium has 6 passing browser tests (walk-in flow 9.6 s including explicit ≤7 s pending handoff; complaints 4.4 s; 2 accessibility/axe smoke; 2 route smoke). See [the verification ledger](docs/verification.md) for scope and unverified release checks (WebKit, load, full negative matrix, CI execution).

## Reset or inspect the demo

- **Reset deletes local demo data.** Confirm `DATABASE_URL` points at your disposable demo database, then run `pnpm db:reset -- --yes && pnpm db:seed`. Reset keeps the schema and migration history.
- Operator setup/password reset uses hidden input: `pnpm cli bootstrap "<society>" "<address>" "<time zone>" "<admin name>" "<admin email>" "<guard name>" "<guard email>"` and `pnpm cli reset-password "<email>"`.
- Production uploads fail closed until an approved malware scanner is integrated (`SCAN_MODE=basic` validates structure/decode locally; see [runbook](docs/runbook.md)). Do not use this demo with real resident or visitor data.

## Repository layout

| Path | Purpose |
|------|---------|
| `apps/api/` | Express 5 API server (TypeScript, modular monolith) |
| `apps/web/` | React 19 + Vite SPA (TypeScript strict) |
| `packages/contracts/` | OpenAPI-generated types and Zod schemas |
| `packages/db/` | Migrations, seed, factories, smoke SQL |
| `tests/` | Unit, integration, and Playwright E2E tests |
| `scripts/` | Helper scripts |
| `infra/` | Dockerfiles, nginx config, build script |
| `docs/` | As-built architecture, runbook, verification ledger, agent log |
| `.github/workflows/ci.yml` | GitHub Actions CI |
| `package.json` / `pnpm-lock.yaml` / `pnpm-workspace.yaml` | Workspace configuration and lockfile |
| `compose.yaml` | Docker Compose for local and production deployment |
| `dev.sh` | Local development helper (gitignored, not published) |

## Troubleshooting

| Problem | Fix |
|---------|-----|
| `docker compose` says no configuration file was provided | Change directory to the cloned `Courtyard-App` folder containing `compose.yaml` and `package.json`. |
| Docker cannot connect to `dockerDesktopLinuxEngine` | Start or restart Docker Desktop, wait for the Linux engine to finish starting, then verify `docker info` shows server details. |
| `pnpm db:migrate` fails to connect | Start Docker Desktop and run `docker compose up -d --wait db` from the repository root before migrating. |
| `pnpm db:seed` refuses to seed | Confirm `DATABASE_URL` points to the local/demo database, then temporarily set `$env:DEMO_SEED = "true"` in PowerShell and retry. Remove it afterward with `Remove-Item Env:DEMO_SEED`. |
| Sign-in says the request did not come from Courtyard | Open `http://localhost:5173` exactly; do not use `127.0.0.1`, another port, or a different protocol. |
| Port 5432 or 8080 is already in use | Set `PG_PORT` and update both `DATABASE_URL` and `TEST_DATABASE_URL`; set `WEB_PORT` for the Compose nginx container. |
| `pnpm` is not recognized | Install Node.js 24 or later, run `npm install --global pnpm@12.24.0`, then reopen PowerShell. |
| Session lost after API restart | Expected in dev if using in-memory store; in Compose, sessions persist in PostgreSQL. |
| Upload returns 503 in production | Production uploads fail closed until an approved malware scanner is integrated. |
| E2E tests fail to start | Ensure API and web servers are running; set `PLAYWRIGHT_BASE_URL` and `TEST_DATABASE_URL`. |

## Security

- All seeded accounts share the local-only password `Courtyard!Demo42`. Never use this demo with real resident or visitor data.
- `.env` holds local-only secrets and is gitignored. Never commit real credentials.
- Session cookies are HttpOnly, Secure on HTTPS, SameSite=Lax. CSRF tokens are required on all writes.
- Production requires HTTPS `APP_ORIGIN`, strong database credentials, `DEMO_SEED=false`, and `SCAN_MODE=basic` (or an integrated scanner). Config rejects violations.

## Contributing

1. Fork the repository and create a feature branch from `main`.
2. Run `pnpm install --frozen-lockfile` to install dependencies.
3. Make your changes and run the full check suite: `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`.
4. For database changes, add an additive migration under `packages/db/migrations/` and update `packages/db/smoke.sql` if needed.
5. Submit a pull request. CI gates on frozen install, contract generation diff, format, lint, types, unit tests, integration tests, E2E tests, build, and dependency review.
6. Do not add production mocks, hard-coded authorisation, inert buttons, or frontend-only role checks.
