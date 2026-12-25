# Courtyard architecture (as built)

## Runtime shape

- **Web** — React 19 + Vite 8 single-page app at `apps/web` (`src/app/router.tsx`, `src/shared/api/client.ts`, `src/ui` design system). Same-origin calls to `/api/v1`; session cookie is HttpOnly and CSRF is sent as `X-CSRF-Token`. TanStack Query handles server state and jittered polling (`src/shared/polling.ts`: 5 s gate/pending, 30 s feeds).
- **API** — Express 5 + TypeScript modular monolith at `apps/api/src/app.ts`. Routers: `modules/identity`, `modules/society`, `modules/visits`, `modules/complaints`, `modules/notices`, `modules/files`. Shared platform: config/validation, PostgreSQL pool and transactions, errors, Argon2id hashing, idempotency, cursor pagination, bounded Busboy multipart, audit, rate limiting (`src/platform`, `src/middleware`).
- **Persistence** — PostgreSQL 17 with migration baseline `packages/db/migrations/001_initial.sql`. `packages/db/src/migrate.ts` uses `node-pg-migrate`'s SQL loader with its advisory lock and `pgmigrations` history table. `packages/db/src/seed.ts` provides an idempotent synthetic demo dataset with fixed UUIDs; `factories.ts` provides test builders.
- **Background job** — `apps/api/src/jobs/run.ts` + `tasks.ts`: advisory-locked expiry of pending/approved visits, hourly session/retry purge, and optional retention purge (`RETENTION_ENABLED`). Expiry is committed before cleanup; in-flight visits are skipped and retried next cycle. Expiry is also applied effectively in reads, so jobs are not an authorization dependency.
- **Static edge** — `infra/Dockerfile.web` builds the SPA and serves it through nginx (`infra/nginx.conf.template`) with `/api` proxied to the API, SPA fallback, `/healthz`, and query-free logs. `infra/Dockerfile.api` builds a Node 24 image running compiled `server.mjs`, `job.mjs`, `cli.mjs` and `migrate-cli.mjs` as the unprivileged `node` user.

## Data relationships

```mermaid
erDiagram
  SOCIETIES ||--o{ BLOCKS : contains
  BLOCKS ||--o{ FLATS : contains
  FLATS o|--o{ USERS : houses
  USERS ||--o{ SESSIONS : authenticates
  FLATS ||--o{ VISITS : receives
  USERS ||--o{ COMPLAINTS : reports
  STAFF o|--o{ COMPLAINTS : handles
  COMPLAINTS ||--|{ UPDATES : records
  COMPLAINTS o|--o| FILES : photo
  NOTICES o|--o{ FILES : includes
  NOTICES ||--o{ TARGETS : selects
  BLOCKS ||--o{ TARGETS : receives
  NOTICES ||--o{ RECEIPTS : versions
  USERS ||--o{ RECEIPTS : reads
  USERS ||--o{ AUDIT : acts
  USERS ||--o{ RETRIES : retries
```

Composite `(society_id, id)` keys enforce tenant-safe references in SQL; repositories still scope every query by the session's society. Current occupant history is gated by `users.occupancy_start`. Audit rows store only actor/entity/action/request id (no free text or files).

## Deployment architecture

Local development uses Docker Compose with `db`, `api`, `web`, and `job` services defined in `compose.yaml`. The Compose file runs `db:migrate` once as a one-shot task, then starts `api`, `web`, and `job`. Production deploys the same images with `NODE_ENV=production`, `DEMO_SEED=false`, `SCAN_MODE=basic` (or an integrated scanner), and `TEST_CLOCK_ENABLED=false`. The Vite production build is served through nginx with SPA fallback excluding `/api`. Production secrets must be supplied through a managed secret store, not committed to the repository.

## Routes and permissions

| Resource                        | Resident                                                       | Security                                        | Admin                                             |
| ------------------------------- | -------------------------------------------------------------- | ----------------------------------------------- | ------------------------------------------------- |
| `/login`, `/me`, `/logout`      | public / self                                                  | self                                            | self                                              |
| `/society`, `/blocks`, `/flats` | own society read                                               | own society read                                | read + update society, create block/flat          |
| `/residents`                    | `/me` only                                                     | `/me` only                                      | list/create/update (move, deactivate, reactivate) |
| `/visits` + invite/decide       | own flat since occupancy start; invite; approve/reject pending | society list/detail; create walk-in; enter/exit | society read/filter                               |
| `/complaints`                   | own tickets; create, comment, feedback                         | none (403)                                      | society triage/assign/priority/status/comment     |
| `/notices`                      | published + targeted; explicit per-version read                | none (403)                                      | drafts/published, create/edit/publish             |
| `/files/{id}`                   | parent policy (own complaint or visible notice)                | none (403)                                      | parent policy in own society                      |

Frontend routes in `apps/web/src/app/router.tsx`: `/login`, `/home`, `/visits`, `/visits/new`, `/visits/:id`, `/gate`, `/gate/new`, `/complaints`, `/complaints/new`, `/complaints/:id`, `/notices`, `/notices/new`, `/notices/:id`, `/notices/:id/edit`, `/settings`, `/directory`, fallback not-found. Role checks in the UI are convenience only; the API enforces authorization on every request.

## Security model

- **Sessions**: 32-byte random `sid` cookie, digest-only storage, Argon2id (19 MiB, 2 passes, parallelism 1), absolute 8h expiry, SameSite=Lax, Secure on HTTPS, origin check on every write including login, session-bound CSRF, revocation on move/deactivation/logout.
- **Authorisation**: deny by default. Identity, role, society, and inferred ownership are never accepted from requests; the active user and scope are rechecked in every transaction, including files, counts, cursor pages, and alternate filters.
- **Versioned writes**: lock parent rows (`FOR UPDATE`), check scope + version, bump once, write audit + timeline atomically. Visit and membership writes use flat-first lock order. Idempotency keys use transaction advisory locks, canonical request fingerprints, and 24 h retention for the four create commands.
- **Visit expiry**: computed in reads before status filters/pagination; entry checks the validity window after locks. Walk-ins to empty flats are rejected; last-occupant departure with an inside visit is blocked; departures expire outstanding invites/approvals.
- **Complaints**: strict state machine `open → assigned → in_progress → resolved → closed`; resolution 5–2000 chars required only on resolve and preserved on close; append-only timeline; feedback only by reporter on resolved/closed.
- **Notices**: resident visibility is `published` + targeted in SQL before pagination; receipts keyed `(notice_id,user_id,version)` and explicit; edits preserve `publishedAt`, bump version and make the notice unread; admin responses omit `read`.
- **Files**: bounded multipart (16 MiB request, 5 MiB/file, ≤3 notice attachments, 1 complaint photo), magic-byte/MIME agreement, image re-encode via sharp stripping metadata with 20 MP cap, PDF parse with pdf-lib. Served as `application/octet-stream` attachment with `nosniff`, private no-store, safe content-disposition. Production uploads fail closed (503) until an approved malware scanner is integrated; local/basic mode validates structure and decode only.
- **Known departures**: staff has only GET/POST per OpenAPI (no PATCH/deactivate endpoint; inactive staff can exist in seed/factories); phone is masked in all visit responses; `PATCH /residents/{id}` replaces all mutable fields as required by the contract; expiry job logs system attribution because `audit.actor_id` requires a user row.

## Design tokens and accessibility

`apps/web/src/ui/tokens.css` implements the blueprint palette (canvas `#F5F5EF`, ink `#153B34`, primary `#105749`, amber/green/crimson status pairs), spacing scale 4–48 px, 10 px controls, 18 px sections, 48 px touch targets, Georgia welcome headings, system sans elsewhere. Layouts: mobile single column with bottom tabs and safe areas, compact nav at tablet, 224 px sidebar at ≥1024 px. Shared accessibility primitives include skip link, `PageHeading` focus management, `AnnouncerProvider` single live region, Radix Dialog focus trap/return, `ErrorSummary`, `FormField` labels/hints/errors, `ResponsiveList` table→cards, and reduced-motion handling. Automated axe/responsive checks are listed in the verification ledger.

## Local environment differences

Local `.env` uses host port `55433` for PostgreSQL (port 5432 was occupied in this environment) and `18080` for the Compose web container (8080 occupied). Defaults remain 5432/8080 in `.env.example` and Compose. `.env` holds local-only secrets and is gitignored.

## Change log

- Initial release: full visitor approval, gate entry/exit, maintenance complaints, society notices, file attachments, role-based access control, audit logging, and idempotent write handling.
- Planned extensions: device notifications, staff workload tracking, localisation, accessible language options, partitioned file storage, background processing.
