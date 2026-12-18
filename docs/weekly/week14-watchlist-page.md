# Phase 3, Week 14: Watchlist page

## Goal

Turn the W13 watchlist backend into a page the user actually lives in: `/watchlist` with the saved
titles, a type filter, sorting, removal, and a nav entry that shows how many titles are saved.

## Decisions

| Decision | Rationale |
|----------|-----------|
| **URL is the state** (`?type=`, `?sortBy=`, `?sortOrder=`, `?page=`) | Same pattern as the list and search pages: linkable, refreshable, back/forward works. Defaults (`ALL`, `added`, `desc`, `1`) are omitted from the URL. |
| **Dedicated `WatchlistCardComponent` instead of `MediaCardComponent`** | Rows carry more than a poster and a title: item type, episode code (`S1 E2`), a remove action and "added/released" date. Forcing them into `MediaCardDto` would have leaked watchlist concerns into every list page. |
| **`GET /api/watchlist/count`** | The nav badge must be accurate for the *whole* list. A filtered list response cannot give the real total when older pages shift after removals, and the local saved-key set only knows what the session observed. |
| **List responses seed item ids into `WatchlistService`** | Before this, a row listed from the server had no id, so `remove(target)` failed with "id is unknown" after a reload. Every listed row now remembers its id. |
| **Removal calls `removeById(id, target)`** | Rows on this page always know their id; going through the key lookup was unnecessary indirection. |
| **`DELETE` is a single statement** | `deleteByIdAndUserId(id, userId)` returns the affected row count; 0 → 404. One query instead of load-then-delete, same ownership semantics. |
| **Sort control defaults direction per field** | "Recently added" reads newest-first; title, release date and rating read ascending. A separate asc/desc toggle remains for the exceptions. |
| **Type tabs are buttons, not links** | They change query params without changing the route, so the pager and scroll position behave like the other list pages; `aria-pressed` conveys state. |
| **Per-row errors, single in-flight removal** | A failed DELETE keeps the row and shows the backend message under it; starting a second removal while one is running is ignored. |

## Backend changes

| Change | File |
|--------|------|
| `deleteByIdAndUserId(id, userId)` returning the affected count | `user/repository/WatchlistItemRepository.java` |
| `remove` uses that single statement, 404 when nothing was deleted | `watchlist/WatchlistService.java` |
| `count(userId)` → `countByUserId` | `watchlist/WatchlistService.java` |
| `GET /api/watchlist/count` → `{ "count": n }` | `watchlist/controller/WatchlistController.java`, `dto/WatchlistCountDto.java` |

No migration: `V3` already has `idx_watchlist_items_user` for the count.

## Frontend changes

| Piece | File |
|-------|------|
| Page (URL state, load/remove/retry, tabs, sort, pager) | `pages/watchlist/watchlist.{ts,html,css}` |
| Card (type badge, episode code, links, remove) | `shared/watchlist-card/watchlist-card.{ts,html,css}` |
| Row ids seeded from list responses, `removeById`, server count | `core/watchlist/watchlist.service.ts` |
| Guarded route `/watchlist` | `app.routes.ts` |
| Desktop nav link, account-menu entry, mobile bottom tab, count badge | `app.html`, `app.css` |
| Count loaded when a session starts (`sessionStarted`) and on app start | `app.ts`, `core/auth/auth.service.ts` |
| Profile placeholder links to the watchlist | `pages/profile/*` |

### Episode links

Episodes link to their parent show (`/tv/details/{detailId}`); the card still shows the episode code
and subtitle so the row is unambiguous. A deep link into the season page remains possible later
(`detailId` + `seasonNumber` are both in the DTO).

## Verification

- **Backend**: `./mvnw test` — 246 tests, including new service tests (single-statement removal, 404
  path, count) and controller tests (`/count` shape), plus the H2 flow test (count reflects removals
  and is per-user).
- **Frontend**: `npm test` — 124 tests in 22 files. New specs cover the service (row ids, `removeById`,
  count fallback/reset, per-page seeding), the card (links, episode codes, remove, error/removing
  states) and the page (URL defaults and parsing, unknown type, tab navigation, sort direction,
  removal + count refresh, per-row error, retry, empty states, pager bounds).
- **E2E**: `e2e/smoke.spec.ts` gains a watchlist walk-through (guard redirect back, rows and nav
  count, type filter and sort in the URL, removal updates grid and count). Mocked API; the watchlist
  mocks now return rows, a count, and handle DELETE.

### Testing notes (zoneless harness)

These specs run under the Angular CLI's zoneless test runner, unlike the app itself (which boots with
zone.js). Two consequences worth remembering for future page specs:

- `ngOnInit` is not flushed on its own; the spec drives rendering with `fixture.detectChanges()`.
- A change between two checks is reported as `NG0100`, so tests answer requests and render in one
  helper step rather than leaving the page "loading" between assertions.

## Known gaps

- **Episode save state is still not preloaded on season pages.** Visiting the watchlist seeds it for
  the session, but a fresh load of a season page shows episode toggles unsaved until one is clicked.
- **Removal is not optimistic.** The row stays until the DELETE succeeds (button disabled, spinner
  label); this was chosen over optimistic removal to keep the count and pager honest.
- **No "clear all"** and no bulk selection; not requested for this week.
- **Sorting is server-side but not filterable by year/genre.** The watchlist snapshot does not store
  genres yet.
