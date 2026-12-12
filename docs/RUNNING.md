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

Allowed frontend origins are configured with `KINO_CORS_ALLOWED_ORIGINS` (comma-separated). The default in `application.properties` allows `http://localhost:4200` and the deployed Vercel origin; set the variable to add or replace origins without touching code.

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

First start logs Flyway applying `V1`/`V2`, then `Started KinoApplication`.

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
cover the full auth flow through the real security chain (`AuthFlowIntegrationTest`). Because of that,
**the Flyway migrations themselves are not exercised by `./mvnw test`**. To verify them against real
PostgreSQL, start the dev database and boot the app once:

```bash
docker compose up -d db
cd kino-backend && KINO_JWT_SECRET=$(openssl rand -base64 48) ./mvnw spring-boot:run
# look for "Successfully applied 2 migrations" and a clean startup (Hibernate validates the schema)
```

A Testcontainers-backed `-Pit` profile is planned so this check runs in CI as well.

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
- Database: PostgreSQL container, healthy before the backend starts; data persists in the `kino-pgdata` volume (`docker compose down -v` to reset, which also drops all accounts)

The production frontend build uses the relative `/api` URL, which the nginx config proxies to `backend:8080`.

## Deployed environments

- Frontend: https://kino-one-eta.vercel.app/ (Vercel proxies `/api` to the backend via `vercel.json`)
- Backend: https://kino-wt69.onrender.com (Render free tier — first request may take ~1 minute to wake)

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
| Backend tests fail on context startup | Should not happen — tests are hermetic. If it does, check `kino-backend/src/test/resources/application.properties` |
