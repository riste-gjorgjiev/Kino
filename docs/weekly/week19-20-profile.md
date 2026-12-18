# Phase 3, Weeks 19–20: Profile & Activity

## Goal

Replace the placeholder account page with the signed-in user's private activity page: counts at the
top and four tabs (watchlist, favorites, ratings, reviews), each paged from its own endpoint. This
also **closes Phase 3**.

## Decisions

| Decision | Rationale |
|----------|-----------|
| **Private profile** | This is "your" activity, shown to you. Public/shared profiles need a user-by-name surface, visibility settings and a privacy model — Phase 4 social work. |
| **One summary endpoint** | `GET /api/profile/summary` returns the four counts and your average score in one request instead of four round trips. The page needs it for the header and tab badges. |
| **Tabs read the existing endpoints** | `GET /api/watchlist`, `/api/favorites`, `/api/ratings`, `/api/reviews/mine` already exist and page identically, so no new list endpoints were needed. |
| **Active tab in the URL** | `/profile?tab=ratings&page=2`, consistent with the watchlist page; linkable and refresh-safe. The watchlist is the default tab, so its URL stays clean. |
| **No profile editing** | Display name / password changes are auth-hardening work (Phase 5) — they need re-authentication rules and a `PATCH` endpoint. Not folded into a "display" week. |
| **Reuse of the watchlist card** | Watchlist and favorites render with the existing card; ratings and reviews use compact read-only rows. |

## API (new)

| Method | Path | Result |
|--------|------|--------|
| GET | `/api/profile/summary` | `{watchlistCount, favoriteCount, ratingCount, reviewCount, averageScore}` for the caller |

`averageScore` is the average of the caller's own 1–10 scores, or `null` when they have none (one
`avg()` query on the ratings table). Everything else is reused.

## Frontend

- `core/profile/profile.service.ts` — summary plus the four paged feeds.
- `pages/profile/` — real page replacing the W11 placeholder:
  - Header with avatar, display name and email.
  - Stats strip: watchlist, favorites, ratings, reviews, average score.
  - Four tabs with count badges; the active tab and page live in the URL.
  - Watchlist/Favorites as a card grid; Ratings as rows with five half-stars; Reviews as rows with
    body, watched date, score and a Rewatch badge.
  - Per-tab empty states, pager, and load/error/retry handling; a failing summary shows an inline
    error without blocking the tabs.

## Verification

- **Backend:** 298 tests (+4: profile service counts/average, controller shape and null average).
- **Frontend:** 159 tests (+9: identity and stats, default tab, tab switching updates the URL, rating
  stars, review rows, empty states, tab + page from the URL, retry, summary error).
- **Live:** fresh account showed all-zero summary with `averageScore: null`; after saving, favoriting,
  rating and reviewing, `GET /api/profile/summary` returned `1/1/1/1` with `averageScore 8.0`, and all
  four feed endpoints returned the expected page shape. The SPA serves `/profile` (200).

## Known gaps

- **No profile editing** (display name, password, avatar) — Phase 5.
- **No public profiles** — Phase 4.
- **Stats are recalculated per page load**, not cached; four indexed counts are cheap at this scale.
