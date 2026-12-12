# Phase 3, Week 13: Watchlist (save / remove)

## Goal

Let a signed-in user save movies, TV shows and individual episodes, list what they saved, and
remove it. The dedicated `/watchlist` page with filters and sorting is **W14**; this week ships the
backend feature and the "save" half of the UI (a toggle on details pages and on each episode row).

## Decisions

| Decision | Rationale |
|----------|-----------|
| **Snapshot at save time** (title, subtitle, poster, release date, rating) | The watchlist renders without calling TMDB, so a TMDB outage cannot empty it. Same shape will serve favorites/ratings/reviews. |
| **Snapshot comes from TMDB, never from the client** | The request only carries ids; nobody can write arbitrary text into the table. |
| **Scope: movie, TV show and episode** | Adding episodes now avoids an awkward model change later. People are deliberately out (see follow-ups). |
| **`MediaItemType` (MOVIE/TV/EPISODE)** separate from `MediaType` (MOVIE/TV) | The database must tell a show apart from one of its episodes; public card DTOs keep using `mediaType`, which is `TV` for episodes. |
| **Idempotent `PUT /api/watchlist`: 201 new / 200 existing** | Double clicks and retries cannot create duplicates; the response always carries the row (and its id, which DELETE needs). |
| **Re-saving refreshes the snapshot** | Ratings and posters drift; adding again is a natural refresh that keeps the original position. |
| **DELETE → 204, unknown/foreign id → 404** | Watchlists are private; another user's id is indistinguishable from a missing one. |
| **Illegal shapes → 409** (episode without season/episode, or a movie carrying them) | Clear contract; also enforced by CHECK constraints in the database. |
| **Personal state on details** (`personal.inWatchlist`, `null` for anonymous) | One request renders the save button correctly. |

## Schema — `V3__create_watchlist_items.sql`

```
watchlist_items(id, user_id → users ON DELETE CASCADE, item_type, tmdb_id, parent_tmdb_id,
                season_number, episode_number, title, subtitle, poster_url, release_date,
                vote_average, created_at)
```

- **`uk_watchlist_items_owner`** — a *unique index* over
  `(user_id, item_type, tmdb_id, season_number, episode_number) NULLS NOT DISTINCT`, so a movie/TV row
  (NULL season/episode) is deduplicated too. It is declared as an explicit `CREATE UNIQUE INDEX`
  because Hibernate's own unique-constraint mapping created only the FK index on H2.
- CHECK constraints reject episodes without season/episode numbers and non-episodes carrying them.

## API

| Method | Path | Auth | Result |
|--------|------|------|--------|
| PUT | `/api/watchlist` | bearer | `{mediaType, tmdbId, seasonNumber?, episodeNumber?}` → **201** new / **200** existing `WatchlistEntryDto` |
| DELETE | `/api/watchlist/{id}` | bearer | **204**; **404** if not yours |
| GET | `/api/watchlist` | bearer | `page` (20/page), `sortBy=added\|title\|releaseDate\|rating`, `sortOrder`, `itemType` |
| GET | `/api/movies/{id}`, `/api/tv/{id}` | optional bearer | now include `personal: {inWatchlist}` or `null` |

`WatchlistEntryDto` carries `detailId` (+ season/episode for episodes) so the client builds links to
the existing details/season pages, plus `mediaType` so media cards can render rows unchanged.

Service notes:

- `MediaSnapshotService` resolves one snapshot per title (one or two TMDB calls, Caffeine-cached for
  10 minutes). An episode needs its show and season; a missing episode → **404**.
- Saves are transactionally idempotent: the DB unique index is the final arbiter and a lost race
  returns the winner's row with 200.
- `MediaDetailsService` gained a `viewerId` overload; the controller passes the JWT principal's id
  (never a client parameter), costing one indexed existence check per details request.

## Frontend

- `core/watchlist/watchlist.service.ts` — singletons holding the saved keys (`MOVIE:550`,
  `EPISODE:1396:1:2`) and row ids, so every button on a page stays in sync. Seeded from the details
  response or the first watchlist page; reset on sign-out (`AuthService.sessionCleared`).
- `shared/watchlist-button` — optimistic toggle with revert + message on error; anonymous users are
  sent to `/login?returnUrl=…`. A compact variant is used on episode rows.
- Details page: the button sits under the title meta row. Season guide: one compact toggle per episode.

## Fixes made along the way

- **`MethodArgumentTypeMismatchException` → 400** in `GlobalExceptionHandler`. An invalid enum value
  in a query parameter (`?itemType=PERSON`) used to surface as a 500.
- **Frontend test environment pinned.** Angular 21 runs specs in Node + jsdom; on Node 26 `localStorage`
  is only defined behind `--localstorage-file`, so the previously passing auth specs failed. A
  `src/testing/test-setup.ts` setup file now guarantees `localStorage`/`sessionStorage`.

## Verification

| Check | Result |
|-------|--------|
| `cd kino-backend && ./mvnw test` | **237 tests**, hermetic |
| `cd kino-frontend && npm test -- --watch=false` | **98 tests** |
| `npm run build` | clean |
| `npm run test:e2e` | 2 E2E (smoke + auth + save/unsave flow, mocked API) |
| Real PostgreSQL 18.6 + real TMDB | Flyway applied V1–V3, `validate` passed; add movie 201 → add again 200 → add TV 201 → add episode 201 → unknown episode 404 → list newest-first → other user sees nothing and gets 404 on DELETE → `personal.inWatchlist=true` on details → DELETE 204 |

### H2 cannot verify these

H2 in PostgreSQL mode **reports** the unique index and CHECK constraints in its metadata but does not
enforce duplicates (`NULLS NOT DISTINCT` is PostgreSQL-specific). They are therefore verified on real
PostgreSQL:

```sql
-- run against a dev database after `docker compose up -d db`
INSERT INTO watchlist_items (user_id, item_type, tmdb_id, title) VALUES (1, 'MOVIE', 550, 'x');
INSERT INTO watchlist_items (user_id, item_type, tmdb_id, title) VALUES (1, 'MOVIE', 550, 'y');
-- ERROR: duplicate key value violates unique constraint "uk_watchlist_items_owner"
```

This is the main argument for the deferred Testcontainers `-Pit` profile.

## Follow-ups / backlog

- **W14:** the `/watchlist` page (grid, type filter, sort, remove) reusing `WatchlistService.list`.
- Saving **people** (needs a decision on a "saved people" concept).
- Watchlist count badge in the nav; snapshot refresh job for long-lived entries.
- Episodes saved from a season page are only marked saved after the watchlist page or a save in the
  same session, because the season endpoint does not include personal state yet.

---

*End of W13 summary.*
