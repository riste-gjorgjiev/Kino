# Phase 3, Weeks 15–16: Favorites & Ratings

## Goal

Let a signed-in user mark titles as favorites and score them, independently of the watchlist,
and show both on details pages and episode rows.

## Decisions

| Decision | Rationale |
|----------|-----------|
| **Ratings are 1–10, shown as 5 half-stars** | TMDB's own scale, so no conversion layer and the user's score sits next to `vote_average` naturally. The UI divides by two (`toStars`) and multiplies back (`toScore`). |
| **Favorites live in their own table** (`favorite_items`) | Favoriting and wanting-to-watch are different intents; removing from the watchlist must not silently unfavorite. It is a near-copy of `watchlist_items` (same owner key, `NULLS NOT DISTINCT`). |
| **Ratings table has its own snapshot columns** | Same reasoning as the watchlist/favorites: a future ratings page renders without TMDB. |
| **Re-rating replaces the score** (`PUT`, 201 first / 200 change) | Users change their mind; an error on a second rating would be hostile. |
| **`personal` block grows to `{inWatchlist, favorite, rating}`** | One details request still renders every control. `rating` is the user's score or null. |
| **Star control stored 1–10, half-step hit areas** | Each of the five stars exposes a left and right button so the user can pick 3.5 without a separate slider. Clicking the chosen half clears the rating. |
| **Removal learns the id by listing once** | `personal` deliberately does not carry row ids (that would add three queries per details request). Anything favorited/rated this session knows its id; a title loaded from details triggers a one-off list fetch to find it. |
| **Shared `CountDto`** | The watchlist count DTO moved to `dto/api` so favorites and ratings reuse it instead of repeating the class. |

## API

| Method | Path | Result |
|--------|------|--------|
| PUT | `/api/favorites` | 201 new / 200 existing, body `{mediaType, tmdbId, seasonNumber?, episodeNumber?}` |
| DELETE | `/api/favorites/{id}` | 204; 404 if not yours |
| GET | `/api/favorites` | paged (20), optional `itemType` |
| GET | `/api/favorites/count` | `{count}` |
| PUT | `/api/ratings` | 201 first / 200 changed, body `{…, score}` (1–10, 400 otherwise) |
| DELETE | `/api/ratings/{id}` | 204; 404 if not yours |
| GET | `/api/ratings` | paged (20, newest update first), optional `itemType` |
| GET | `/api/ratings/count` | `{count}` |

All require a bearer token, like the rest of `/api/**`.

## Schema — `V4__create_favorites_and_ratings.sql`

- `favorite_items` — mirrors `watchlist_items` (`uk_favorite_items_owner NULLS NOT DISTINCT`, CHECKs for episode shape).
- `ratings` — same owner key plus `score INT CHECK (score BETWEEN 1 AND 10)` and `updated_at`.

## Frontend

- `core/models/personal.models.ts` — targets, `personalKey`, `toStars`/`toScore`, entry DTOs.
- `core/favorites/favorite.service.ts`, `core/ratings/rating.service.ts` — signal state, seeds, counts, and the list-lookup removal.
- `shared/favorite-button/` — heart toggle, same behaviour as the watchlist button (optimistic, revert on error, sign-in redirect).
- `shared/star-rating/` — five half-star control with hover preview and clear-by-reclick.
- Details page: favorite button beside the watchlist one, star control under the actions; episode rows get a compact favorite button and a star control.

## Verification

- **Backend:** 272 tests. New service tests (created/changed, episode shape, conflicts, 404, ordering, owner keys) and controller tests (201/200, score bounds → 400, count).
- **Frontend:** 141 tests. New specs for both services (add/remove, count, list fallback), the favorite button (toggle, captured id, fallback, redirect, revert) and the star control (ten hit areas, rate, change, clear, revert, redirect).
- **Live stack:** rebuilt containers, Flyway applied **V4** on the real Postgres, and a scripted flow returned 201→200 on re-favorite, 201→200 on re-rate, 400 for score 11, correct `personal`, and 204 + count 0 after delete.

## Known gaps

- **`personal` does not carry row ids**, so the first un-favorite/un-rate after a page load costs one extra list request. Acceptable for now; if it becomes hot, expose the ids on `personal`.
- **Ratings appear on details and episode rows only** — there is no ratings page yet (W19–W20 profile work is the natural home).
- **No half-star keyboard shortcuts** beyond tabbing through the ten hit areas.
