# Running & Testing Kino

The single source of truth for running the app. Other docs link here instead of repeating these commands.

## Prerequisites

- Java 21
- Node.js 22 + npm
- Docker + Docker Compose (for the containerised stack, or just for PostgreSQL)
- A TMDB API key — https://www.themoviedb.org/settings/api

## Environment setup

Create a `.env` file in the **repository root** (used by Docker Compose) and one in `kino-backend/` (used by Spring Boot locally):

```bash
cp .env.example .env
# then edit .env:
#   TMDB_API_KEY=your_real_key
#   KINO_JWT_SECRET=$(openssl rand -base64 48)
```

`.env` is gitignored — never commit real keys. `.env.example` is the tracked template. Values are read
as a Java properties file, so **do not quote them**.

| Variable | Required | Purpose |
|----------|----------|---------|
| `TMDB_API_KEY` | yes | TMDB access |
| `KINO_JWT_SECRET` | yes | JWT signing key, at least 32 characters. The app refuses to start without it. |
| `KINO_DB_URL` | no | Defaults to `jdbc:postgresql://localhost:5432/kino` (Compose sets `…@db:5432`) |
| `KINO_DB_USER` / `KINO_DB_PASSWORD` / `KINO_DB_NAME` | no | Default `kino` / `kino` / `kino` (local only) |
| `KINO_CORS_ALLOWED_ORIGINS` | no | See below |

Schema is managed by Flyway (`kino-backend/src/main/resources/db/migration`) and applied automatically
on backend start; Hibernate only validates it (`ddl-auto=validate`).

Allowed frontend origins are configured with `KINO_CORS_ALLOWED_ORIGINS` (comma-separated). The default in `application.properties` allows `http://localhost:4200` and the Cloudflare Pages production origin (`https://kino.riste-gjorgjiev.dev`); set the variable to add or replace origins without touching code. Add `https://*.pages.dev` or specific preview URLs when you need to test deployed previews.

The backend listens on `${PORT:8080}`; container platforms and the Oracle VM can override the port through `PORT`.

## Local development

Start PostgreSQL first (either Compose or your own server):

```bash
docker compose up -d db          # PostgreSQL 18 on localhost:5432, data in the kino-pgdata volume
```

With a different local server, create a `kino` database and point `KINO_DB_URL`/`KINO_DB_USER`/
`KINO_DB_PASSWORD` at it.

Backend:

```bash
cd kino-backend
./mvnw spring-boot:run
# http://localhost:8080  (API under /api, health at /actuator/health)
```

First start logs Flyway applying `V1` through `V7`, then `Started KinoApplication`.

Frontend (separate terminal):

```bash
cd kino-frontend
npm install
npm start
# http://localhost:4200
```

The dev frontend calls `http://localhost:8080/api` directly (see `src/environments/environment.ts`).

## Tests

Backend (hermetic — no `.env`, Docker or PostgreSQL required):

```bash
cd kino-backend
./mvnw test
```

Tests use an in-memory H2 database in PostgreSQL mode (`ddl-auto=create-drop`, Flyway disabled) and
cover the real security chain and user flows. Because of that, **the Flyway migrations themselves are
not exercised by `./mvnw test`**. CI boots against real PostgreSQL, and local migration verification uses
a disposable database:

```bash
docker compose up -d db
cd kino-backend && KINO_JWT_SECRET=$(openssl rand -base64 48) ./mvnw spring-boot:run
# look for "Successfully applied 7 migrations" and a clean startup (Hibernate validates the schema)
```

CI performs the empty-database boot twice. S4 also verified a populated V1–V5 → V6 upgrade on PostgreSQL
18, including backfill deduplication, metadata fallback, legacy `REVIEW` rows, null-key uniqueness, and a
second boot. S5 subsequently passed its eight summary/batch integration tests on a separate disposable
PostgreSQL 18 database and a fresh V1–V6 Flyway boot with Hibernate validation. S6 verified a fresh V1–V7
boot twice and a populated V6 → V7 upgrade on disposable PostgreSQL 18: exact-target review backfill had
zero mismatches, episode/parent metadata stayed distinct, `watched_on` remained `NOT NULL`, and pin slot,
uniqueness, and Like-delete cascade constraints passed. S7 subsequently used an isolated Compose project,
ports, and disposable volume for a clean V1–V7 boot and forced second boot, then verified registration and
`POST /api/watched/check` against real PostgreSQL 18 (authentication, no-store, user/media isolation,
episode/Diary-only exclusion, and unmark behavior). Its mobile Lighthouse audit scored 84 performance,
96 accessibility, 100 best practices, and 92 SEO. Use a separate disposable database for upgrade tests;
do not wipe a development volume.

Frontend:

```bash
cd kino-frontend
npm test -- --watch=false
```

End-to-end (Playwright, mocked API — no backend or TMDB key needed):

```bash
cd kino-frontend
npm run test:e2e
```

The tests mock the API (including `/api/auth/*`) with Playwright route handlers, so they need neither a backend nor a TMDB key; one test drives sign-in → guarded route → sign-out. The config starts `ng serve` on `127.0.0.1:4200` automatically. If Playwright's bundled browser is unavailable, point it at a system Chromium:

```bash
PLAYWRIGHT_CHROMIUM_PATH=/usr/bin/chromium npm run test:e2e
```

Production build:

```bash
cd kino-frontend
npm run build
```

## Docker Compose

```bash
docker compose up -d --build
docker compose ps
docker compose logs -f
docker compose down
```

- Frontend: http://localhost:4200 (nginx serves the SPA and proxies `/api/` to the backend container)
- Backend: http://localhost:8080
- Database: PostgreSQL container, healthy before the backend starts; data persists in the `kino-pgdata` volume (`docker compose down -v` to reset, which also drops all accounts). The volume is mounted at `/var/lib/postgresql`: Postgres 18+ refuses a mount at `…/data`.
- Compose reuses existing images. After pulling code that changes the backend or frontend, start with `docker compose up -d --build` (or `docker compose build`) — otherwise an old image runs silently (e.g. without `/api/auth`).
- Seed the root `.env` with `KINO_JWT_SECRET` (plus `KINO_DB_NAME/USER/PASSWORD` if you are not using the `kino` defaults); Compose passes it to the backend and warns on every command otherwise.

The production frontend build is configured with the absolute API URL of the hosted backend (`https://api-kino.riste-gjorgjiev.dev/api`). The Docker image rewrites it back to the relative `/api` at build time so the nginx proxy to `backend:8080` keeps the Compose stack same-origin.

## Deployed environments

- Frontend: https://kino.riste-gjorgjiev.dev/ — Angular SPA on **Cloudflare Pages** (static, config in `kino-frontend/wrangler.jsonc`)
- Backend: https://api-kino.riste-gjorgjiev.dev — Spring Boot container on an **Oracle Cloud VM**, built and pushed by GitHub Actions and deployed via SSH
- Database: **Neon PostgreSQL** (managed)

### Neon wiring

`neon.ts` declares the project's Neon services (plain Postgres here) and the branch policy; `neon init` links the project in `.neon` and `neon env pull` writes the connection strings into `.env`:

| Variable | Endpoint | Used by |
|----------|----------|---------|
| `DATABASE_URL` | pooled (`-pooler`) | the application's Hikari pool |
| `DATABASE_URL_UNPOOLED` | direct | Flyway migrations |

Start the backend against Neon with the `neon` profile:

```bash
cd kino-backend
SPRING_PROFILES_ACTIVE=neon ./mvnw spring-boot:run
```

`NeonDataSourceEnvironmentPostProcessor` converts Neon's `postgresql://` URLs into the `jdbc:postgresql://` form Spring needs and splits pooled/direct per Neon's guidance (migrations must not run through PgBouncer). While the profile is active its derived properties take precedence over `KINO_DB_URL`/`KINO_DB_USER`/`KINO_DB_PASSWORD`, so a stale local `.env` cannot point the app at a different database than the one Flyway migrates.

Useful commands:

```bash
neon config plan                        # dry-run the neon.ts diff
neon deploy                             # apply neon.ts and pull env
neon checkout dev --create              # branch-first development
neon connection-string                  # direct connection string
```

Because Pages serves static files only, the SPA calls the backend directly, so the Pages origin must be listed in `KINO_CORS_ALLOWED_ORIGINS` on the VM. Local development and Docker Compose still use the same-origin `/api` proxy and are unaffected.

### Backend deployment (Oracle Cloud VM)

`.github/workflows/deploy-backend.yml` runs on pushes touching `kino-backend/**` (or manually):

1. Builds `kino-backend/Dockerfile` for `linux/amd64` and pushes `ghcr.io/riste-gjorgjiev/kino-api:latest` to GHCR.
2. SSHes into the VM (`ORACLE_HOST`, `ORACLE_SSH_KEY` secrets) and runs `docker compose -f docker-compose.prod.yml pull backend && up -d` in `~/kino-api`.

One-time VM setup:

```bash
mkdir -p ~/kino-api && cd ~/kino-api
# copy docker-compose.prod.yml and create .env with TMDB_API_KEY, KINO_JWT_SECRET,
# the Neon DATABASE_URL / DATABASE_URL_UNPOOLED pair (see `neon env pull`) and
# KINO_CORS_ALLOWED_ORIGINS
docker login ghcr.io -u riste-gjorgjiev   # PAT with read:packages
docker compose -f docker-compose.prod.yml up -d
curl -s http://localhost:8081/actuator/health
```

`docker-compose.prod.yml` sets `SPRING_PROFILES_ACTIVE=neon`, so the container reads its database from the Neon variables and runs Flyway against the direct endpoint on first boot.

The container listens on host port `8081` (port `8080` belongs to the photography-portfolio backend on the same VM); the Cloudflare `api-kino` origin points at it.

> Do not reuse the photography project's `docker-compose.prod.yml` — it hardcodes that project's build/image and container names.

### Frontend deployment (Cloudflare Pages)

Pages builds the Angular app itself; `wrangler.jsonc` tells it which folder to upload (`dist/kino-frontend/browser`) and to serve `index.html` for unknown routes (SPA fallback). In the Pages project set the root directory to `kino-frontend`, the build command to `npm ci && npm run build`, and the output directory to `dist/kino-frontend/browser`.

## Troubleshooting

| Symptom | Cause / fix |
|---------|-------------|
| `401`/`Invalid API key` from TMDB | `TMDB_API_KEY` missing or wrong in `.env` |
| `docker compose up` asks for `TMDB_API_KEY` / `KINO_JWT_SECRET` | Create the root `.env` (see above) |
| Backend refuses to start with a JWT error | `KINO_JWT_SECRET` missing or shorter than 32 characters |
| Backend fails with "Schema validation: missing table" | Flyway did not run — check the datasource URL/user and that `spring-boot-starter-flyway` is on the classpath |
| Watchlist save returns 502 | The title could not be resolved on TMDB (bad/expired `TMDB_API_KEY`, or TMDB is down). Nothing was written; retry once TMDB is reachable. |
| `401 Authentication required` from `/api/…` | The media API now requires a bearer token; sign in through the app or send `Authorization: Bearer <token>` |
| Frontend can't reach the API locally | Backend not running on :8080, or CORS origin missing from `kino.cors.allowed-origins` |
| Deployed frontend loads but every API call fails while `curl` succeeds | CORS — the Pages origin is missing from `KINO_CORS_ALLOWED_ORIGINS` on the VM; restart the container after editing `.env` (`docker compose -f docker-compose.prod.yml up -d`) |
| Backend tests fail on context startup | Should not happen — tests are hermetic. If it does, check `kino-backend/src/test/resources/application.properties` |
