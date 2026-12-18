# Phase 3, Weeks 17–18: Reviews (a review log)

## Goal

Let a signed-in user keep a **log** of reviews for a movie or TV show: many dated entries per
title, each with its own text, optional 1–10 score, the date it was watched, and a "rewatch" flag.
Everyone signed in can read a title's reviews; only the author can edit or delete an entry.

## Decisions

| Decision | Rationale |
|----------|-----------|
| **Reviews are a log, not one record per title** | People rewatch films. "Reviewed last night" and "first viewing in 2020" are both legitimate, so the owner key is *not* unique: the log grows. |
| **Rewatch = a new entry, not an edit** (`POST`), with a `rewatch` checkbox | Matches how people think: a second viewing is another log line, and the checkbox marks it as such. |
| **`watchedOn` is separate from `createdAt` and changeable** | The entry date the user cares about is when they watched it, which may be months ago or corrected later. The server defaults it to today. |
| **Score is optional (1–10)** | Text-only notes are valid; when present it reuses the ratings scale, and the title shows an average across scored entries. |
| **Public to signed-in users; 403 vs 404** | Reviews are readable by anyone signed in, so "not yours" is a permission fact (403), unlike the watchlist/favorites where a foreign id is indistinguishable from a missing one (404). |
| **`MediaTarget` extracted** | The episode-shape validation was about to be copied a fourth time; it now lives in one record used by watchlist, favorites, ratings and reviews. |
| **Malformed JSON → 400 globally** | While testing reviews, an unreadable body surfaced as a 500. `GlobalExceptionHandler` now maps `HttpMessageNotReadableException` to 400 — a cross-cutting fix. |

## API

| Method | Path | Result |
|--------|------|--------|
| POST | `/api/reviews` | 201, a new log entry `{mediaType, tmdbId, seasonNumber?, episodeNumber?, body, score?, watchedOn?, rewatch}` |
| PUT | `/api/reviews/{id}` | 200 (author only), 403 otherwise, 404 if gone |
| DELETE | `/api/reviews/{id}` | 204 (author only), 403 otherwise |
| GET | `/api/reviews?mediaType=&tmdbId=&seasonNumber?=&episodeNumber?=&page=` | one page + `summary {count, averageScore}` |
| GET | `/api/reviews/mine` | the caller's own log, newest first |
| GET | `/api/reviews/count` | `{count}` |

`ReviewDto` carries the author's display name, `mine`, the score, `watchedOn`, `rewatch`, and the
usual `detailId`/season/episode so entries link back to their title.

## Schema — `V5__create_reviews.sql`

`reviews(user_id, item_type, tmdb_id, parent_tmdb_id, season_number, episode_number, body, score,
watched_on, rewatch, created_at, updated_at)` with CHECKs for a non-blank body, `score` in 1–10, and
the same episode-shape rules as the other tables. No unique owner key (that is the point). Two
indexes: one for a title's reviews, one for a user's log.

## Frontend

- `core/reviews/review.service.ts` — list a title's reviews, create, update, delete.
- `shared/review-section/` — rendered on details pages (after keywords, before recommendations):
  count and average header, a write/edit form with a date picker, rewatch checkbox, five half-star
  score picker and a character counter, then the list of entries. `mine` entries get Edit/Delete;
  delete asks for confirmation.
- The write form is behind the same auth check as the other write actions (anonymous → sign in).

## Verification

- **Backend:** 294 tests. New: `MediaTarget` (5), the review service (create, rewatch as a second
  entry, edit, 403 vs 404, listing + summary, episodes skipping the average), the review controller
  (201, blank body 400, score 400, 403, unreadable body 400, list shape).
- **Frontend:** 150 tests. New `review-section` spec (rendering, mine-only actions, create with
  date/rewatch/score, edit prefilled, validation, save error, delete with confirmation, load error +
  retry).
- **Live two-account check:** Ana wrote a first viewing and a rewatch, Bob wrote one; Bob saw all
  three sorted by watched date with `avg 8.0` and only his own marked `mine`; Bob deleting Ana's entry
  returned **403**, Ana's edit **200**, her delete **204**, blank body **400**, malformed body **400**.

## Known gaps

- **No reviews on episodes in the UI.** The API accepts episodes (and skips the score average for
  them); episode rows only show save/favorite/rate for now.
- **No pagination controls in the section.** The backend pages at 20; the UI shows the first page.
  Titles rarely exceed that yet, but a "load more" is a small follow-up.
- **Average is per title, not weighted or de-duplicated** — every scored entry counts, so a rewatch
  with a new score contributes too. That is arguably correct for a log; noted in case it is not wanted.
- **No moderation/reporting.** Public reviews are only between signed-in users; Phase 4/5 territory.
