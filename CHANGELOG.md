# Changelog

Notable changes to Kino. Format loosely follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); the project is pre-1.0, so entries are grouped by theme rather than strict semver releases. Week-by-week detail lives in [docs/weekly](docs/weekly/).

## [Unreleased]

### Added

- **Phase 3.5 S7 — Person progress and final QA:** full deduplicated cast/crew filmographies with independent role/media filters and sorting, exact-target current-marker progress, read-only watched poster indicators, canonical filtered-URL sharing, and a private no-store `POST /api/watched/check` with bounded 500-ID chunks. Episode and Diary-only activity never inflate parent progress.
- **Final navigation and performance pass:** five-item mobile bottom navigation, touch-accessible account menu, concurrent cold-start landing requests, immediately rendered meaningful landing content, isolated clean V1–V7 verification, and a mobile Lighthouse score of 84 performance / 96 accessibility / 100 best practices / 92 SEO.
- **Phase 3.5 S6 — Profile Overhaul, Diary and Watchlist:** responsive Profile Overview with four Like-backed pinned favorites, current-marker Watched grid, chronological mixed `REVIEW`/`WATCH` Diary, personal ratings histogram, repaired review cards with edit/delete, and dense Watchlist grid with inline add and accurate 200/201 duplicate feedback. Profile email and raw 1–10 display bugs are removed; external scores are labeled TMDB.
- **V7 profile/review persistence:** Like-backed `profile_pinned_favorites` slots with ownership/uniqueness/cascade constraints, review-owned snapshots with exact-target legacy backfill and bounded fallback, expanded private profile summary, no-store `GET /api/diary`, and batch-hydrated Watched rows with exact-target `hasReview`. Fresh V1–V7 and populated V6 → V7 PostgreSQL 18 verification passed.
- **Phase 3.5 S5 — Letterboxd-style details and poster actions:** responsive three-column movie/TV details, full-bleed backdrops, linked cast/crew metadata tabs, guest/member action panels, public 10-bar community ratings histograms, and reusable keyboard/touch poster quick-actions with optimistic rollback.
- Public exact-target `GET /api/ratings/{mediaType}/{tmdbId}/summary` with average stars, all ten rating buckets, diary-based watch counts and Likes. Episode activity is deliberately excluded from parent TV totals.
- Private `POST /api/personal/batch` for up to 50 full targets, returning authoritative personal state and row IDs through five bulk reads without TMDB calls and with `Cache-Control: no-store`. Collection-level hydration prevents N+1 card requests, post-log saves revalidate only their target, and late responses are session/mutation guarded.
- Full detail metadata: complete cast, ordered Director/Writer/Creator/Cinematography/Composer groups with person links, spoken languages, production countries, and IMDb IDs (TV aggregate credits and external IDs included). Reviews expose display-ready `ratingStars` while retaining raw `score` for edits.
- **Phase 3.5 S4 — watched and unified logging:** V6 `watched_items` current markers with legacy backfill, typed `REVIEW`/`WATCH` diary entries, idempotent watched APIs, lightweight personal hydration, and atomic `POST /api/logs`.
- Root **Review or log...** modal for movie/TV details and episode rows: title search and hydration, watched date, rewatch, draft half-stars, Like, optional review, accessible focus handling, and mobile/error/double-submit coverage. No navbar LOG; poster quick-actions arrived separately in S5.
- `personal.watched` and `personal.logCount` on movie/TV/episode state, with batch episode enrichment outside public caches. Unmarking preserves history; direct ratings mark watched and remove from Watchlist without rewriting the actual watch date.
- Profile page: private `/profile` with a stats strip (watchlist, favorites, ratings, reviews, average score) and four URL-linked tabs paged from the existing endpoints; `GET /api/profile/summary` supplies the counts.
- Reviews: `reviews` log table (Flyway `V5`) allowing many dated entries per title, each with text, an optional 1–10 score, a changeable watched date and a rewatch flag; `POST`/`PUT`/`DELETE /api/reviews`, plus `GET /api/reviews` (page + average) and `GET /api/reviews/mine`.
- Review log section on details pages: unified modal for new logs, author-only edit/delete for textual reviews, and public lists restricted to `REVIEW` entries (review-less `WATCH` diary rows remain private).
- Malformed or incomplete JSON request bodies now return **400** instead of 500.
- Shared `MediaTarget` helper centralises the episode-shape validation across watchlist, favorites, ratings and reviews.
- Favorites: `favorite_items` table (Flyway `V4`), idempotent `PUT /api/favorites` (201/200), `DELETE`, paged list and `GET /api/favorites/count`.
- Ratings: `ratings` table with a 1–10 score; `PUT /api/ratings` upserts (201 first / 200 change, 400 outside 1–10), `DELETE`, paged list and count. S4 adds atomic watched/watchlist-removal side effects; clearing a rating leaves both unchanged.
- `personal` on details now includes `favorite`, `rating`, `watched`, and `logCount` alongside `inWatchlist`; season/episode payloads receive the same viewer state without polluting shared caches.
- Heart favorite toggle on details pages and episode rows; five half-star rating control that clears by re-clicking the current score.
- CI workflow: backend tests plus a Flyway check against PostgreSQL 18, frontend tests and both builds, and the mocked-API Playwright suite, on every push and PR.
- Watchlist page: `/watchlist` with type tabs (All / Movies / TV / Episodes), sorting (recently added / title / release date / rating, asc–desc) and pagination; state lives in the URL.
- Watchlist rows: dedicated card with item-type badge, episode code and parent-show link, release/added date and a per-row remove action with inline errors.
- `GET /api/watchlist/count` for the saved total; nav entry (desktop, account menu, mobile bottom tab) with a live count badge.
- List responses seed item ids into `WatchlistService`, so save toggles and removal work for titles a session never saved.
- Watchlist: `watchlist_items` table (Flyway `V3`) storing a TMDB-resolved snapshot per saved title; `PUT /api/watchlist` (201 new / 200 existing, idempotent), `DELETE /api/watchlist/{id}`, `GET /api/watchlist` (paged, sortable, type filter).
- Movies, TV shows and individual episodes can be saved; another user's items are invisible (404).
- `personal.inWatchlist` on movie/TV details for signed-in callers.
- Frontend `WatchlistService`, a save toggle on details pages and compact toggles on episode rows; saved state resets on sign-out.
- PostgreSQL persistence: Flyway migrations (`users`, `refresh_tokens`), Spring Data JPA entities/repositories, `ddl-auto=validate`; `db` service with a persistent volume and healthcheck in `docker-compose.yml`.
- JWT authentication: `POST /api/auth/register|login|refresh|logout` and `GET /api/auth/me`; 15-minute HS256 access tokens and rotating, hashed, revocable refresh tokens with family-wide revocation on replay.
- `SecurityConfig` (stateless, CORS via a shared `CorsConfigurationSource`, JSON 401/403 through `ApiErrorDto`); public discovery/read routes are anonymous while writes and private user-data routes—including watched, logs, and personal hydration—require a bearer token.
- Frontend auth foundation: `AuthService` (signals), `authInterceptor` (single-flight refresh + replay), `authGuard`/`guestGuard`, `TokenStorage`, login and register pages, guarded profile, account menu (desktop) and Profile/Sign-in tab (mobile).
- `KINO_DB_*` and `KINO_JWT_SECRET` environment variables (see `.env.example`); JWT secret validated at startup.
- Person/actor detail pages: `GET /api/person/{id}` with biography, profile, dates, and a merged movie+TV filmography (sorted by date, capped at 50).
- Frontend person page (`/person/:id`) with filmography grid; cast cards on details pages now link to it.
- Mobile bottom tab bar (Home, Movies, TV, Search) for ≤768px screens.
- Carousel touch-swipe and keyboard (arrow key) navigation.
- `prefers-reduced-motion` support and global focus-visible styling.
- Lazy-loaded routes via `loadComponent`; per-route bundle chunks.
- TV season and episode support: season list, season details and episode list endpoints (`/api/tv/{id}/seasons`, `/api/tv/{id}/seasons/{n}`, `/api/tv/{id}/seasons/{n}/episodes`).
- TV details season selector and episode guide component.
- Keywords, similar titles and TMDB recommendations on details pages, merged and de-duplicated ("More Like This").
- Trailer/video gallery with a YouTube modal.
- Year-range filtering, sorting by rating/date/title, and pagination on list and search endpoints.
- Backend unit/integration tests (JUnit 5, Mockito, `@WebMvcTest`, `MockRestServiceServer`).
- Frontend unit tests (Vitest) for pages and shared components, including `media-card`, `media-carousel` and the season guide.
- Playwright E2E smoke test with mocked API routes (home → details → list → search).
- `CHANGELOG.md` (this file).

### Changed

- Detail, episode and poster Watch/Like/Watchlist/Rating controls now share keyed personal state and one per-target write coordinator. Removals use batch-provided IDs rather than recursive list fetches, and active community summaries refresh only after relevant exact-target writes.
- Invalid enum/typed query parameters now return 400 (`ApiErrorDto` with `fieldErrors`) instead of 500.
- Frontend tests run with a pinned `localStorage` setup file, so the suite no longer depends on the Node version.

- Backend tests run on H2 in PostgreSQL mode (`create-drop`, Flyway off); the full auth flow is covered by `AuthFlowIntegrationTest`. Frontend gained specs for the auth service, interceptor, guards, pages and navigation.
- `GlobalExceptionHandler` maps upstream network failures to 502, hides internal messages on 500, and handles `NotFoundException`/`ConflictException`/`DataIntegrityViolationException`/`BadCredentialsException`.

- Recommendations + similar cap aligned at **12** items.
- Media cards, cast cards, keyword chips, and episode cards now have consistent hover/active transitions.
- All images lazy-load; the initial JS bundle dropped from ~395 kB to ~301 kB after route splitting.
- Caffeine caches added for TV seasons; cache statistics recorded.
- Filtering/pagination now uses TMDB's `totalPages`/`totalResults`; the UI states that filters apply to the current page.
- CORS origins are externalised via `KINO_CORS_ALLOWED_ORIGINS`; the wildcard Vercel preview pattern was removed.

### Deployment

- Frontend moved from Vercel to **Cloudflare Pages** (`kino-frontend/wrangler.jsonc`, SPA fallback); `vercel.json` removed.
- Production bundle calls the backend directly at `https://api-kino.riste-gjorgjiev.dev/api`; the Docker image rewrites it to the relative `/api` for local Compose.
- Backend moved from Render to an **Oracle Cloud VM** container, built in GitHub Actions and pushed to GHCR (`.github/workflows/deploy-backend.yml`, `docker-compose.prod.yml`).
- Database is a managed **Neon PostgreSQL**; Flyway applies the schema on first boot.
- Backend port is configurable via `PORT` (default `8080`); the default CORS origin is now the Pages domain.

### Database (Neon)

- Neon (Lakebase Postgres) linked as infrastructure-as-code: `neon.ts`, `.neon`, root `package.json` with `@neon/config`.
- `NeonDataSourceEnvironmentPostProcessor` derives the JDBC datasource from `DATABASE_URL` (pooled) and `spring.flyway.*` from `DATABASE_URL_UNPOOLED` (direct), activated by `SPRING_PROFILES_ACTIVE=neon`; `application-neon.properties` sets sensible pool sizes.
- Root `package.json` gained `build` / `start` / `test` / `neon:*` scripts delegating to `kino-frontend`.
- Shared `ImageUrlBuilder` and `MediaCardMapper` replace duplicated image/mapping logic across services.
- Documentation restructured; roadmap and backlog updated (Phase 2 / W5–W10 complete, Phase 3 next).

### Fixed

- Captured removal row IDs before optimistic updates clear local state, preventing failed favorite/watchlist/rating DELETEs. Centralized post-log reconciliation avoids duplicate event seeds and refreshes row IDs after atomic saves. Paginated Watchlist reads no longer erase valid keys hydrated elsewhere, and late batch/action responses cannot reseed a signed-out session.
- Trailer modal now restores focus and scroll state and traps keyboard focus; detail tabs, histogram tooltips and poster popovers support keyboard and touch input.
- HTTP error handling and DTO nullability in the frontend (`posterUrl`, `rating`, `date`).
- Hermetic backend tests that no longer depend on a real `.env`.

[Unreleased]: https://github.com/riste-gjorgjiev/Kino/commits/main
