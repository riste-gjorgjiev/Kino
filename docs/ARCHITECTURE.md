# Architecture

A quick reference for how Kino is put together. Read this before making structural changes.

## Overview

```
Angular SPA  ──HTTP──▶  Spring Boot API  ──RestClient──▶  TMDB API
 (kino-frontend)          (kino-backend)          │           (external)
                                │                └──▶ JPA ──▶ PostgreSQL
                                └── JWT auth (user-owned data)
```

- The backend is the **only** thing that talks to TMDB. It hides the API key and normalises the data.
- The frontend never sees a raw TMDB payload; it consumes Kino's own API DTOs.
- Kino's own (user-owned) data — accounts, sessions, watchlists, favorites, ratings, reviews/diary
  entries and current watched markers — lives in PostgreSQL. TMDB content is never copied into the
  database for the public catalogue; only user-action snapshots are stored.

## Backend layering

```
controller  →  service  →  tmdb/TmdbClient  →  TMDB REST API
     │            │
     │            └── dto/tmdb/**   (internal TMDB-shaped models, never returned to clients)
     └── dto/api/**                 (public models returned to the frontend)
```

| Package | Responsibility |
|---------|----------------|
| `controller` | HTTP endpoints, request params, Bean Validation. Thin. |
| `service` | Mapping TMDB → API DTOs, filtering/sorting/pagination, enrichment, caching. `MediaCardMapper` and `util.ImageUrlBuilder` hold shared mapping/image logic. |
| `tmdb.TmdbClient` | One method per TMDB endpoint; builds URLs and deserialises into `dto/tmdb/**`. |
| `dto/api` | **Public** API contract. Safe to serialise to the frontend. |
| `dto/tmdb` | **Internal** TMDB models. Must not leak into responses. |
| `user` | Accounts: `entity/User`, `entity/RefreshToken`, `Role`; repositories; `security/KinoUserPrincipal` + `KinoUserDetailsService`. |
| `auth` | Identity: `AuthController`, `AuthService`, `JwtService`, `RefreshTokenService`, `JwtAuthenticationFilter`, `JsonSecurityErrorHandler`, auth DTOs. |
| `watchlist` | User-owned saved titles: `WatchlistController`, `WatchlistService`, `MediaSnapshotService` (TMDB → display snapshot), request/entry DTOs. |
| `watched` | Current watched markers, idempotent mark/unmark and paged/filterable history. |
| `logs` | Atomic unified logging across watched, watchlist, ratings, favorites and diary entries. |
| `personal` | Full-target personal state, lightweight hydration and batch episode enrichment. |
| `media` | Shared `MediaTarget` validation and target-aware write coordination. |
| `config` | CORS (`CorsConfigurationSource`), caching, REST client, request logging, `SecurityConfig`, `JwtProperties`, `AuthConfig`. |
| `util` | Small stateless helpers (e.g. `ImageUrlBuilder`). |
| `exception` | `GlobalExceptionHandler` + `ApiErrorDto`; `NotFoundException` (404), `ConflictException` (409). |
| `resources/db/migration` | Flyway migrations (`V1__…`). Schema is owned here, never by Hibernate. |

### DTO rules

1. `dto/tmdb/**` mirrors TMDB JSON. `dto/api/**` is what the frontend consumes.
2. Never return a `dto/tmdb/**` type from a controller.
3. `MediaCardDto` (list item) and `MediaDetailsDto` (details page) are the two core public models.
4. `MediaType` (enum `MOVIE`/`TV`) is used for typing media; it serialises as `"MOVIE"`/`"TV"`.
5. **Frontend mirroring:** `dto/api/**` is mirrored by hand in `kino-frontend/src/app/core/models/*.ts`. When you change a backend API DTO, update the matching frontend interface in the same change.
6. TV seasons use `SeasonDto` (list), `SeasonDetailsDto` (season + episodes) and `EpisodeDto`; these are public models and must stay separate from the TMDB season/episode DTOs.
7. Watchlist rows store a **snapshot** (`MediaSnapshotDto`) captured when the title is saved, so lists never need TMDB to render. The snapshot is refreshed when the title is saved again.
8. Entities (`user.entity.*`) are **persistence** models. Never return an entity from a controller; map it to a `dto/api` model (see `AuthResponse`, `UserDto`).
9. Auth request DTOs (`auth.dto.*Request`) carry Bean Validation annotations so failures flow into the same `fieldErrors` shape as every other endpoint.
10. `PersonalStateDto` contains `inWatchlist`, `favorite`, `rating`, `watched`, and `logCount`. It is viewer-specific and must never be inserted into public TMDB cache entries. Batch hydration additionally returns nullable watchlist/favorite/rating row IDs so removals never walk list pages.
11. `reviews.entry_type` distinguishes public `REVIEW` rows from private, review-less `WATCH` diary rows. `logCount` includes both; public review feeds and review counts include only `REVIEW`.
12. Community summaries are exact-target aggregates. Movie/TV queries include null season/episode predicates, so episode activity never rolls into a parent TV show. `totalWatches` uses `REVIEW` + `WATCH` diary rows, never current `watched_items` markers.

### Filtering, sorting, pagination

- `MediaFilterService.filterAndSort(...)` is the single place that applies `yearFrom`/`yearTo` and sorts by `rating`/`date`/`title`.
- `MediaFilterService.toPage(...)` builds the public page using TMDB's `totalPages`/`totalResults`, so paging metadata is not derived from a filtered subset.
- Filtering operates **within a single TMDB page** (20 items); it is not applied across the whole TMDB result set. The UI states this explicitly.

## API surface

| Method | Path | Notes |
|--------|------|-------|
| GET | `/api/home/landing` | Public, cached hero and six popular cards |
| GET | `/api/home/activity` | Bearer. Latest six unique rating/review targets; never cached |
| GET | `/api/movies/browse` | Public Discover/trending with normalized filters and legacy aliases |
| GET | `/api/movies/genres` | Public film genres; 24-hour cache |
| GET | `/api/tv/browse` | Public Discover/trending with normalized filters and legacy aliases |
| GET | `/api/tv/genres` | Public TV genres; 24-hour cache |
| GET | `/api/reviews/recent` | Public six unique recent-review targets; snapshot metadata cached |
| GET | `/api/movies/{id}` | Film details (full cast, grouped crew, languages, countries, IMDb/TMDB ids, videos, keywords, recommendations) |
| GET | `/api/movies/trending` | `window=day\|week` |
| GET | `/api/movies/popular` | |
| GET | `/api/movies/top-rated` | |
| GET | `/api/movies/upcoming` | |
| GET | `/api/tv/{id}` | TV details (aggregate cast/crew, creators, external IMDb id, languages, countries, videos, keywords, recommendations) |
| GET | `/api/tv/{id}/seasons` | Season list (TMDB seasons sorted by season number) |
| GET | `/api/tv/{id}/seasons/{seasonNumber}` | Season metadata + ordered episode list |
| GET | `/api/tv/{id}/seasons/{seasonNumber}/episodes` | Episode list only |
| GET | `/api/tv/trending` | `window=day\|week` |
| GET | `/api/tv/popular` | |
| GET | `/api/tv/top-rated` | |
| GET | `/api/tv/on-the-air` | |
| GET | `/api/search/movie` | `query` |
| GET | `/api/search/tv` | `query` |
| GET | `/api/search/all` | `query`, multi-search (films, TV and people) |
| GET | `/api/person/{id}` | Person details (bio, filmography) |
| POST | `/api/auth/register` | Public. `{email, password, displayName}` → 201 `AuthResponse`; duplicate → 409 |
| POST | `/api/auth/login` | Public. `{email, password}` → 200 `AuthResponse`; bad credentials → 401 |
| POST | `/api/auth/refresh` | Public. `{refreshToken}` → 200 rotated `AuthResponse`; replayed token → 401 and its family is revoked |
| POST | `/api/auth/logout` | Bearer. `{refreshToken}` → 204 (idempotent) |
| GET | `/api/auth/me` | Bearer. Current `UserDto` |
| PUT | `/api/watchlist` | Bearer. `{mediaType, tmdbId, seasonNumber?, episodeNumber?}` → 201 new / 200 existing entry (idempotent) |
| DELETE | `/api/watchlist/{id}` | Bearer. 204; 404 when the item is not yours |
| GET | `/api/watchlist` | Bearer. `page` (20/page), `sortBy=added\|title\|releaseDate\|rating`, `sortOrder`, `itemType` |
| PUT | `/api/watched` | Bearer. Idempotent current marker; optional `removeFromWatchlist` (default true); 201 new / 200 existing |
| DELETE | `/api/watched/{mediaType}/{tmdbId}` | Bearer. Removes only the current marker; episode season/episode query params required; history preserved |
| GET | `/api/watched` | Bearer. Paged history with `mediaType`, personal `minRating`, `decade`, `sortBy`, `sortOrder`, `page` |
| GET | `/api/personal` | Bearer. Lightweight `{target, snapshot, personal}` hydration for a full media target |
| POST | `/api/personal/batch` | Bearer. Up to 50 full targets; authoritative state + row IDs, five bulk reads, no TMDB calls, `Cache-Control: no-store` |
| GET | `/api/ratings/{mediaType}/{tmdbId}/summary` | Public exact MOVIE/TV aggregate: averageStars, totals and all ten distribution buckets; uncached |
| POST | `/api/logs` | Bearer. Atomic watched/watchlist/rating/favorite/diary write; returns authoritative personal state |

Legacy media list endpoints accept `page`, `yearFrom`, `yearTo`, `sortBy`, `sortOrder`. Browse endpoints accept the canonical `BrowseRequest` parameters plus deprecated bookmark aliases, normalized before caching and TMDB mapping. Direct `PUT /api/ratings` also marks watched and removes the target from Watchlist in the same transaction; clearing a rating has no watched/watchlist side effect.

Actuator: `GET /actuator/health`, `GET /actuator/mappings`.

### Authentication & authorization

- Stateless: `Authorization: Bearer <access token>` (HS256 JWT, 15-minute lifetime, claims
  `sub`=user id, `email`, `role`).
- Access rules: `/api/auth/register|login|refresh`, `OPTIONS /**`, `/actuator/health/**`, and
  anonymous `GET` media/search/person routes, `/api/home/landing`, `/api/reviews/recent` and the exact
  title-review collection `/api/reviews` and exact `GET /api/ratings/{mediaType}/{tmdbId}/summary`
  are public. **Every other `/api/**` endpoint requires a valid access token**, including
  `/api/home/activity`, `/api/reviews/mine`, `/api/reviews/count`, `/api/personal/batch`, personal
  rating reads and all writes; anything else is denied.
- Refresh tokens are 256-bit random values, stored only as SHA-256 hashes, grouped into a family per
  login. Rotation revokes the previous token; presenting a revoked token revokes the whole family.
- 401/403 are rendered as `ApiErrorDto` JSON by `JsonSecurityErrorHandler`.
- Every account is `USER`; registration cannot choose a role.
- Details responses carry the viewer's `personal` state for signed-in callers and `null` for anonymous ones; the viewer id always comes from the JWT, never from a request parameter. Movie/TV details and season/episode payloads include `watched` and `logCount`; episode enrichment uses copied DTOs and batch queries outside the public cache. `/api/watched`, `/api/logs`, `/api/personal`, and `/api/personal/batch` are private. Community summaries expose only exact-target aggregate counts, never diary bodies or viewer state.

## Frontend structure

```
src/app/
├── core/models/          # hand-written DTO interfaces mirroring dto/api
├── kino-api.service.ts   # single HttpClient wrapper for the backend
├── core/auth/            # AuthService (signals), authInterceptor, authGuard/guestGuard, TokenStorage
├── core/watchlist/       # WatchlistService: saved-key signals + list/add/remove
├── core/forms/           # describeError (ApiErrorDto → user message)
├── pages/                # routed pages: home (guest/member split), media-list-page, search, details, person,
│                         # auth/login, auth/register, profile (guarded)
├── core/watched/         # current watched state and APIs
├── core/logs/            # atomic log API and root modal state/events
├── core/personal/        # keyed state, 50-target batch hydration and write coordination
├── core/ratings/         # personal ratings and exact-target community summaries
├── shared/               # reusable components: media-card/media-poster-card, media-carousel,
│                         # filter-controls, video-*, keyword-section,
│                         # trailer-modal, log-modal, rating-input, detail-metadata-tabs,
│                         # detail-action-panel, ratings-histogram,
│                         # season-episode-guide, watchlist/watched/favorite buttons
└── app.routes.ts         # route table
```

- Standalone components only; no `NgModule`.
- Templates use the built-in `@if`/`@for` control flow (not `*ngIf`/`*ngFor`).
- Routes are **lazy-loaded** via `loadComponent` in `app.routes.ts`.
- Route conventions: `/movies/:category`, `/tv/:category`, `/movies/details/:id`, `/tv/details/:id`, `/person/:id`, `/search`, `/login`, `/register`, `/profile` (guarded).
- Auth: `core/auth/` holds `AuthService` (signals), `authInterceptor`, `authGuard`/`guestGuard` and `TokenStorage`. The interceptor attaches the bearer token, refreshes once on a 401 (single-flight, shared by concurrent requests) and replays the request; a failed refresh clears the session and redirects to `/login?returnUrl=…`. The session lives in `localStorage` under `kino.auth.*`.
- Navigation shows Sign in / Create Account or an account menu, with Films, Shows, Lists and inline autocomplete search. A root **Review or log...** modal is hosted outside routed pages; there is no navbar LOG button.
- Mobile uses a fixed bottom tab bar. S5 poster quick-actions are hydrated by the owning collection (never one request per card), appear on hover/focus and have a touch disclosure. Detail pages use responsive grid areas for poster, title, actions, content and histogram.
- The API base URL comes from `environment.apiUrl`:
  - dev (`environment.ts`): `http://localhost:8080/api`
  - prod (`environment.prod.ts`): `https://api-kino.riste-gjorgjiev.dev/api`; the Docker build rewrites it to relative `/api` behind nginx

## Configuration

- Backend config lives in `kino-backend/src/main/resources/application.properties`.
- The TMDB key is read from the `TMDB_API_KEY` env var (`.env` is loaded optionally via `spring.config.import`).
- Database: `KINO_DB_URL` / `KINO_DB_USER` / `KINO_DB_PASSWORD` (defaults target `localhost:5432/kino`; Compose overrides the host to `db`). Schema is managed by Flyway (`resources/db/migration`) with `ddl-auto=validate`.
- JWT: `KINO_JWT_SECRET` is required (≥ 32 characters) and the app fails fast without it; lifetimes are `kino.jwt.access-token-ttl` / `refresh-token-ttl`.
- `kino.cors.allowed-origins` is a comma-separated allow-list, overridable with `KINO_CORS_ALLOWED_ORIGINS` (defaults to local dev plus the deployed Vercel origin; wildcard patterns are intentionally not used). It backs a single `CorsConfigurationSource` bean shared by Spring Security and MVC.

## Caching

- Caffeine cache names: list endpoints (`trendingMovies`, `popularMovies`, …), normalized `movieBrowse`/`tvBrowse`, search, TV seasons (`tvSeasons`, `tvSeasonDetails`, `tvSeasonEpisodes`), media snapshots, and the public `homeLanding` response. `movieGenres` and `tvGenres` use a 24-hour policy. User-specific `/api/home/activity` and the public `/api/reviews/recent` endpoint are never cached; their snapshot metadata is cached.
- Entries expire 10 minutes after write unless a cache specifies otherwise; cache statistics are recorded. Season/episode personal state is added to copied DTOs after the shared TMDB cache, never stored in that cache.
- Community rating summaries and batch personal hydration are deliberately uncached. Summary entries already active in the frontend refresh after relevant exact-target writes; episode actions never invalidate a parent TV summary. Personal batch responses are generation-guarded so late responses cannot overwrite newer actions or a signed-out session.

## Testing

- **Backend:** JUnit 5 + Mockito. Service tests are plain unit tests; controller tests use `@WebMvcTest`; `TmdbClient` is tested against `MockRestServiceServer`. Tests are hermetic — they use `src/test/resources/application.properties` (H2 in PostgreSQL mode, `ddl-auto=create-drop`, Flyway off) and never need a real `.env` or database.
  - Boot 4's `@WebMvcTest` slice loads Spring Security auto-configuration *and* user `@Configuration` classes, so slice tests import `TestSecurityConfig` and exclude `SecurityConfig`/`JwtAuthenticationFilter` to keep media endpoints open.
  - `AuthFlowIntegrationTest`, `HomeFlowIntegrationTest`, `BrowseFlowIntegrationTest`, `RecentReviewFlowIntegrationTest`, `LogFlowIntegrationTest`, `LogRollbackIntegrationTest`, `RatingSummaryFlowIntegrationTest` and `PersonalBatchFlowIntegrationTest` boot the full application (H2) and drive the real filter chain, including auth, public/private access, atomic logging, rollback, exact-target aggregates, batch hydration, episode cache isolation and watch-history semantics.
  - Flyway migrations are verified against real PostgreSQL (see `docs/RUNNING.md`). S4 additionally passed a populated V5 → V6 upgrade, second boot, and fresh empty V1–V6 boot on PostgreSQL 18.
- **Frontend:** Vitest. Component/page specs plus service tests, including batch chunking/deduplication, stale-response protection, optimistic rollback, row-ID capture, exact-summary invalidation, accessible tabs/histogram and poster popovers.
- **E2E:** Playwright tests (`kino-frontend/e2e/`) with mocked API routes, so they need neither a backend nor a TMDB key. They cover public/member discovery, details and histogram updates, batch-hydrated poster actions, logging, rollback, keyboard flows and mobile layouts.

See [RUNNING.md](RUNNING.md) for commands.
