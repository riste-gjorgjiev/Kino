
# 🎬 Kino — Phase 3.5: Letterboxd UX & Public Discovery Overhaul

> **Document version:** 1.3
> **Target domain:** `kino.riste-gjorgjiev.dev`
> **Prerequisites:** Phase 1–3 complete (PostgreSQL + Flyway V1–V5, JWT auth, watchlist, favorites, 1–10 ratings, dated reviews, private profile)
> **Status markers:** ✅ Done · 🚧 In progress · ⬜ Not started · ⏸️ Deferred to Phase 4+

---

## 1. Objective & Scope Guardrails

Transform Kino from a TMDB-style dark dashboard into a **Letterboxd-inspired, public-first cinema tracking app** without jumping ahead into Phase 4 social/list features.

### Strict Scope Rules for Implementation
1. **Public Read, Authenticated Write:** Anonymous visitors MUST be able to browse the landing page, `/films`, `/shows`, inline search, `/search`, `/movies/details/:id`, `/tv/details/:id`, and `/person/:id` without logging in. All write actions (watch, watchlist, favorite, rate, log, review) remain guarded by JWT auth and prompt guests to sign in.
2. **Standardize User-Facing Rating Scale to 5 Stars:** Keep integer `1–10` half-step storage in PostgreSQL, but display **all** Kino user ratings, review scores, and profile averages on a `0.5–5.0` star scale (e.g., `9` in DB → `4.5 ★`). Only TMDB external scores remain labeled as TMDB if shown.
3. **No Phase 4 Feature Creep:** Do NOT implement custom lists backend, follow/followers, public `/u/:username` profiles, friend activity feeds, review likes/comments, or review tags in this phase. Only add clearly marked `⏸️ Phase 4 Hook` UI placeholders where specified.
4. **Preserve Existing Quality Bars:** Every step ships vertically with JUnit 5 / `@WebMvcTest` backend tests, Vitest unit tests, and updated Playwright E2E coverage. Schema-changing steps include Flyway migrations (`V6__` starts with S4) and real-PostgreSQL verification.

---

## 2. Step-by-Step Execution Plan

| Step | Focus | Primary Deliverables | Status |
|------|-------|----------------------|--------|
| **S1** | Public Access, Auth Boundaries & Navbar Overhaul | Public read routes/endpoints, dual-state Letterboxd navbar (guest vs logged-in), inline autocomplete search bar, `/lists` placeholder, CORS config for `kino.riste-gjorgjiev.dev` | ✅ |
| **S2** | Public Landing Page & Logged-In Home Split | Cinematic landing page at `/` for guests (live popular backdrop, CTA, 5–6 popular titles, feature showcase); streamlined logged-in Home with Phase 4 social slots marked | ✅ |
| **S3** | Server-Side Browse Hub (`/films` & `/shows`) | TMDB `/discover` & `/trending` backend integration; single-page Letterboxd Browse hub with Year/Decade, Rating, Popular (week/month/all-time), Genre filters + inline search bar; ditch navbar dropdowns | ✅ |
| **S4** | Watched Primitive & Unified Log Modal | `V6` Flyway migration (`watched_items` + typed diary entries), auto-watched/watchlist-removal rules, root log modal with title search, watched date, rewatch flag, half-star rating, Like and optional review; details and episode entry points | ✅ |
| **S5** | Letterboxd-Style Detail Pages & Ratings Histogram | Full-bleed backdrop, 3-column layout, compact right-hand Action Panel (guest CTA vs member controls), tabbed `Cast | Crew | Details | Genres`, community ratings histogram, poster hover quick-actions | ✅ |
| **S6** | Profile Overhaul, Diary View & Bug Fixes | `V7` profile overhaul (four Like-backed pins + review snapshots), repaired review metadata and 5-star displays, Profile Overview, dense Watched grid, chronological Diary, personal histogram and Watchlist quick-add | ✅ |
| **S7** | Person Page Progress & Final QA Pass | Full cast/crew filmography, independent role/media filters, exact-target watched progress, five-item mobile navigation, isolated clean-stack verification and mobile Lighthouse audit | ✅ |

---

## 3. Detailed Step Specifications

### Step 1 — Public Access, Auth Boundaries & Top Navbar Overhaul ✅

**Goal:** Open all discovery and detail views to guests, enforce read-only detail views when signed out, and replace the current navbar with a clean Letterboxd-style header.

#### Backend
- **SecurityConfig audit:** Ensure `GET` endpoints for movies, TV shows, seasons/episodes, search, person details, genres, and public review lists (the existing `GET /api/reviews?mediaType=...&tmdbId=...` collection + its review summary) permit anonymous access (`permitAll()`).
- **Optional JWT resolution on public detail endpoints:** When an `Authorization: Bearer ...` header is absent or invalid on detail endpoints, return `personal: null` instead of `401`. Never trigger a client-side refresh loop for anonymous visitors.
- **Write protection:** Confirm all `POST / PUT / PATCH / DELETE` endpoints under `/api/watchlist`, `/api/favorites`, `/api/ratings`, `/api/reviews`, and `/api/watched` strictly require authentication (`401` if unauthenticated).
- **Domain CORS readiness:** Document and ensure `KINO_CORS_ALLOWED_ORIGINS` supports `https://kino.riste-gjorgjiev.dev` alongside `http://localhost:4200`.

#### Frontend
- **Route guards:** Remove auth guards from `/`, `/films`, `/shows`, `/search`, `/movies/details/:id`, `/tv/details/:id`, `/person/:id`, and `/lists`. Keep auth guards on `/profile` and `/watchlist`; the guarded `/diary` route arrives with S6.
- **Temporary browse adapter:** `/films` and `/shows` reuse the existing list page in S1, with `category` and `page` query state. Legacy category routes redirect to those URLs with compatibility params; S3 replaces the adapter with the full Browse Hub while preserving bookmarks.
- **Guest read-only details:** Hide detail, episode and review write controls from guests and show Sign In / Create Account CTAs with `returnUrl`. Public descriptions, cast, trailers, seasons, people and reviews remain visible.
- **Top Navbar — Logged-Out State:**
  - Left: `Kino` logo (links to `/`).
  - Center/Right links (in order): `Sign In` (→ `/login`), `Create Account` (→ `/register`), `Films` (→ `/films`, **no dropdown**), `Shows` (→ `/shows`, **no dropdown**), `Lists` (→ `/lists`), and an **actual search input bar** (not a text nav link).
- **Top Navbar — Logged-In State:**
  - Left: `Kino` logo (links to `/`).
  - Links: User menu (`<username> ▾` with Profile, Watchlist with count badge, Diary, Sign Out), `Films`, `Shows`, `Lists`, and inline search bar. Diary is a disabled “Coming soon” control until S6. No **`+ LOG`** button is rendered in the navbar; logging is opened from detail/poster actions in S4.
- **Inline Autocomplete Search Bar:**
  - Debounced (`300ms`) input calling existing multi-search endpoint (`movies`, `tv`, `person`) with a minimum of 2 characters.
  - Renders a floating dropdown directly beneath the search bar showing grouped top matches (small poster/headshot thumbnail, title/name, year, media type badge).
  - Clicking a result navigates directly to its detail page and closes the dropdown; pressing `Enter` or clicking `"See all results for '<query>'"` navigates to `/search?q=...`.
  - Support keyboard navigation (`ArrowDown`, `ArrowUp`, `Enter`, `Escape`) and click-outside dismissal.
- **`/lists` Placeholder Page (`⏸️ Phase 4 Hook`):**
  - Clean empty/preview page explaining custom ranked & unranked lists are coming in Phase 4 (W28–W29), with a button back to `/films`.
- **Remove old nav items:** Delete the `Movies ▾` and `TV Shows ▾` dropdown menus and the standalone `Search` text link from the navbar. Keep legacy routes (`/movies/popular`, `/tv/popular`, etc.) redirecting cleanly to `/films` and `/shows` with corresponding query params so bookmarks don't break.

#### Acceptance Criteria
- [x] Anonymous user can visit `/`, `/films`, `/shows`, `/movies/details/:id`, `/tv/details/:id`, `/person/:id` with zero `401` console errors.
- [x] Typing in the navbar search bar opens a live results list underneath without navigating away; pressing `Enter` opens `/search?q=...`.
- [x] Clicking `Sign In` / `Create Account` opens `/login` and `/register`; `returnUrl` redirects back to the page the user came from after auth.

**S1 verification (2026-12-18):** 309 backend tests, 207 frontend unit tests, 6 Playwright flows and the Angular production build all pass. Coverage includes private/write `401`s, optional JWT personal state and refresh, grouped movie/TV/person autocomplete, keyboard navigation, legacy redirects, guest read-only details, both auth return paths and a 375px mobile flow. No Flyway migration was required for S1.

---

### Step 2 — Public Landing Page (`kino.riste-gjorgjiev.dev`) & Logged-In Home Split ✅

**Goal:** Give logged-out visitors an unmistakable Letterboxd-style landing experience at `/` while giving signed-in members a clean personalized home view.

#### Backend
- Expose a lightweight cached `GET /api/home/landing` (or reuse cached trending endpoints) returning:
  1. Featured hero title (top trending movie with high-res `backdrop_path`, title, release year, TMDB ID, media type, tagline/director credit).
  2. 6 currently popular movies/shows (`poster_path`, title, year, mediaType, id).
- Ensure Caffeine cache serves this anonymously in `<50ms` after warm-up.
- **Member activity:** Expose authenticated, uncached `GET /api/home/activity`, merging existing ratings (`updatedAt`) and reviews (`createdAt`) into the latest six **unique** media targets. The latest action wins per target and the latest non-null score is retained. Resolve metadata only for the final six, reusing rating snapshots or the cached `MediaSnapshotService`; no watched/log schema or S6 review changes are needed.

#### Frontend — Logged-Out Landing Page (`/`)
- **Full-Bleed Backdrop Hero:**
  - High-resolution backdrop of the #1 popular/trending movie right now, smoothly faded into the dark page background at the bottom and sides (navbar overlays cleanly with subtle gradient).
  - Subtle bottom-right credit caption linking to the featured film's detail page (e.g., *Featured: Avengers: Doomsday (2026)*).
  - Centered headline & copy (e.g., *"Track films & shows you've watched. Save those you want to see. Rate and journal your journey."*).
  - Primary CTA button: **Get Started — Create Account** (→ `/register`) and secondary link **Sign In** (→ `/login`).
- **Popular Right Now Strip (5–6 Posters):**
  - Directly overlapping/below the hero fade: a clean 6-poster row of currently popular movies & shows.
  - Clicking any poster opens its detail page as a guest (read-only).
- **"Kino Lets You…" Feature Grid (6 concise cards):**
  1. **Keep a Watchlist** — Save movies, series, and individual episodes to watch next.
  2. **Log & Diary** — Record every watch and rewatch with exact dates.
  3. **Rate with Half-Stars** — Build a personal 0.5–5.0 star archive and see your rating spread.
  4. **Favorite & Showcase** — Heart the titles you love and pin your Top 4 to your profile.
  5. **Write Reviews** — Capture reactions and revisit them anytime.
  6. **Track TV Seasons & Episodes** — Rate and save down to the individual episode.
  - *Note:* Do not advertise unbuilt Phase 4 features (like following friends or shared lists) as live; optionally include one muted `"Coming soon: Custom Lists & Friends Activity"` footer note.

#### Frontend — Logged-In Home (`/`)
- Compact welcome header (`Welcome back, <username>. Here's what's trending...`).
- **Popular Films This Week** row (6 posters) and **Popular Shows This Week** row (6 posters).
- **Your Recent Activity** row (latest 6 unique logged/rated titles from the user's own ratings and reviews, with the most recent action per target; hidden if empty with a prompt to browse `/films`).
- `⏸️ Phase 4 Hook`: Reserve structural slot above Popular rows for `New from Friends` and `Popular with Friends` (W21–W25).

#### Acceptance Criteria
- [x] Visiting `/` logged out shows the popular backdrop hero, Sign In / Create Account CTAs, 6 clickable popular posters, and the feature grid.
- [x] Visiting `/` logged in transitions to the member Home without the marketing feature grid.

**S2 verification (2026-12-18):** 326 backend tests, 220 frontend unit tests, 8 Playwright flows and the Angular production build all pass. Coverage includes public/private security, cache hits, chronological rating/review merging, unique-target deduplication, latest non-null scores, metadata limited to final targets, guest/member transitions, empty activity and independent error states, navbar overlay behavior and mobile layouts. Warm cached landing measured **1.539 ms median / 1.692 ms average** locally with mocked TMDB. No Flyway migration was required for S2.

---

### Step 3 — Server-Side Browse Hub (`/films` & `/shows`) ✅

**Goal:** Replace the old category tabs and current-page-only filters with a true Letterboxd Browse Hub powered by TMDB `/discover` and `/trending`.

#### Backend
- **Genre Endpoints (cached 24h in Caffeine):**
  - `GET /api/movies/genres` → TMDB `/genre/movie/list`
  - `GET /api/tv/genres` → TMDB `/genre/tv/list`
- **Discover / Browse Endpoints:**
  - `GET /api/movies/browse` and `GET /api/tv/browse` accepting query params:
    - `popularWindow`: `week` | `month` | `year` | `all_time` (default: `week` when no other filters are set)
    - `year`: exact year (e.g., `2026`) OR `decade`: e.g., `2020` (maps to `2020-01-01`..`2029-12-31`)
    - `genreId`: TMDB genre ID
    - `minRating`: minimum vote average (or `sortBy=rating_desc`)
    - `sortBy`: `popularity.desc` | `vote_average.desc` | `primary_release_date.desc` | `primary_release_date.asc` (with `vote_count.gte=50` guard on `vote_average.desc` to prevent obscure 1-vote titles dominating)
    - `page`: `1..500`
  - **Window mapping strategy:**
    - `week` (no extra filters) → TMDB `/trending/movie/week` (or `/discover` with `primary_release_date.gte` = today − 30 days for `month`, current year for `year`, and standard `popularity.desc` for `all_time`).
    - When `genreId`, `year`/`decade`, or `minRating` is combined with a window, route through TMDB `/discover/movie` (or `/discover/tv`) with the corresponding date bounds and `sort_by`.
  - Validate all query params with Bean Validation; cache by normalized parameter key in Caffeine.
  - **Implemented precedence:** explicit year/decade overrides Popular window. Any other filter or explicit sort with no window uses all-time Discover; only an unfiltered request defaults to weekly trending. Legacy S1 category/range/sort aliases normalize onto the same Discover queries and cache keys.
  - **Recent reviews:** public exact `GET /api/reviews/recent` returns six unique targets using sorted pages only as needed and metadata only for the final targets. `/mine`, `/count` and writes remain private.

#### Frontend (`/films` and `/shows`)
- **Top Letterboxd Filter Bar:**
  - `BROWSE BY:` dropdown pills for **Year / Decade**, **Rating**, **Popular** (`This Week`, `This Month`, `This Year`, `All Time`), and **Genre** + **Clear filters** when active.
  - Right-aligned **`Find a film` / `Find a show`** inline quick-search box (same autocomplete component scoped to movies or TV).
  - Sync all active filters and `page` to URL query parameters so back-button and shared links work.
- **Default Landing State (no filters active):**
  - Hero row: **`POPULAR FILMS THIS WEEK`** (4–6 large posters with clean pagination/carousel or "More" toggle into full grid).
  - Below: **`RECENTLY REVIEWED ON KINO`** strip (if local reviews exist in DB) + full paginated dense poster grid using the **same weekly response** as the hero (intentional overlap).
- **Filtered State:**
  - Immediately renders the full server-filtered, paginated dense poster grid (5–6 columns on desktop, 2–3 on mobile) with active filter chips and total count.
  - Remove the old *"Filters and sorting apply to the current page of results"* disclaimer.

#### Acceptance Criteria
- [x] Selecting `Genre: Sci-Fi` + `Year: 2020s` + `Sort: Highest Rated` queries the backend and returns paginated results across TMDB's catalog (not just reordering page 1).
- [x] Clicking `Films` in the navbar loads `/films` directly showing Popular Films This Week with zero dropdowns.
- [x] Reloading a filtered URL restores the exact filter state and results.

**S3 verification (2026-12-19):** 372 backend tests, 286 frontend unit tests, 15 Playwright flows and the Angular production build all pass. Coverage includes canonical and legacy query normalization, UTC window precedence, movie/TV field mapping, normalized and 24-hour caches, structured 400s, public/private review security, paged recent-review deduplication, metadata limited to final targets, default/filtered presentations, stale-request protection, scoped search tabs, deep-linked episodes and 375px layouts. Visible terminology is consistently **Films/Film**. No Flyway migration was required for S3.

---

### Step 4 — Watched Primitive & Unified Log Modal ✅

**Goal:** Introduce a current *Watched* marker, append-only diary history, and one reusable logging workflow for movies, TV shows, and episodes.

#### Backend — Flyway `V6__create_watched_items.sql`
- `watched_items` stores **one current marker per user/full media target**, using the existing `BIGINT` IDs, `item_type`, `parent_tmdb_id`, season/episode checks, full snapshots, and `NULLS NOT DISTINCT` owner uniqueness. Episodes use the parent show ID plus season/episode everywhere.
- `last_watched_on` is the actual watch date; `updated_at` is the mutation timestamp. Repeated eye/rating actions preserve the original watch date, while a newer dated log can advance it and a backdated log cannot rewind it.
- Existing `ratings` and `reviews` backfill one deduplicated marker per target. Ratings/reviews are watch evidence; watchlist/favorites only supply metadata. Review-only rows with no local snapshot remain valid and are lazily reconciled through `MediaSnapshotService` (never through TMDB calls inside Flyway).
- `reviews` gains `entry_type`: `REVIEW` for public, non-blank textual reviews and `WATCH` for private, review-less dated diary entries. Existing rows backfill as `REVIEW`. Public title reviews, recent reviews, home activity, profile review counts and averages include `REVIEW` only.
- `personal` now includes `watched` and `logCount` (all `REVIEW` + `WATCH` rows). `watched=true, logCount=0` is valid after an eye/rating action; `watched=false, logCount>0` is valid after unmarking because history is preserved.

#### API (all authenticated)
- `PUT /api/watched` — idempotent mark watched with optional `removeFromWatchlist` (default `true`); returns 201 new / 200 existing and `{target, snapshot, personal}`. Does not create a rating, review, or diary row.
- `DELETE /api/watched/{mediaType}/{tmdbId}` — idempotent 204; episode query params `seasonNumber` and `episodeNumber` are required. Removes only the current marker and preserves ratings, favorites, reviews, and diary history.
- `GET /api/watched` — 20/page with `mediaType`, personal `minRating` (1–10), release `decade`, `sortBy=recent|title|releaseDate|rating`, `sortOrder`, and `page`.
- `GET /api/personal` — lightweight `{target, snapshot, personal}` hydration for the modal's title-change flow.
- `POST /api/logs` — one transaction accepting the full target plus `watchedOn?`, `rewatch?`, `rating?`, `clearRating?`, `favorite?`, and `reviewBody?`. Browser-supplied title/poster/year is not trusted; the server resolves one snapshot. It marks watched, removes from watchlist, applies tri-state rating/Like changes, and appends a diary row only when a date or non-blank review is present:
  - date + blank body → `WATCH`;
  - non-blank body → `REVIEW` (missing date defaults to today using the UTC `Clock`);
  - no date + blank body → state-only update with no diary row.
  - `rating=null` leaves the current score unchanged; `clearRating=true` explicitly clears it and is mutually exclusive with a score. `favorite=true/false/null` adds/removes/leaves unchanged.
  - Rewatch defaults from prior `watched || logCount > 0`; an explicit value may override it. `rewatch=true` without a diary row is rejected. Future dates are rejected. The response returns authoritative target, snapshot, personal state, diary entry/type, and watchlist-removal result.
  - POST is intentionally non-idempotent: every successful request with diary data appends one entry. The frontend prevents double-submit and does not automatically retry.
- Direct `PUT /api/ratings` marks watched and removes from watchlist atomically; clearing a rating does not unmark or restore watchlist. Direct review creation follows the same watched/watchlist invariants and upserts the current rating when scored. Current rating lives in `ratings`; diary scores are historical snapshots. Review targets are immutable on edit.
- Movie/TV details and season/episode responses include personal state. Episode enrichment uses copied DTOs and batch queries **after** the user-agnostic TMDB cache, preventing cross-user cache leaks.

#### Frontend
- Root-hosted `LogModalComponent`, opened from movie/TV details and episode rows via **Review or log...**. No navbar `+ LOG` and no poster quick-actions in S4 (poster overlays remain S5).
- Pre-filled title/poster/year/personal state plus debounced movie/TV title search and lightweight hydration before Save. People are excluded.
- Draft fields: watched-on checkbox/date (today by default), rewatch (default from watched or prior logCount), optional 5000-character review, presentational half-star rating with clear, tri-state Like, and a disabled Phase 4 Tags placeholder. Rating/Like controls make no HTTP requests before the single Save.
- Save prevents duplicates, preserves the draft and shows errors on failure, then seeds authoritative personal state and refreshes watchlist/favorite counts. Details and episode selections are not reloaded. New `REVIEW` entries refresh the review list; `WATCH` entries never appear there.
- Accessible dialog labeling, initial focus, focus trap/restoration, Escape/backdrop close, scroll lock (including session reset), and a 375px layout. Guests see auth CTAs with `returnUrl`, not editable controls.

#### Acceptance Criteria
- [x] Review or log marks watched, removes from Watchlist and updates the badge, and saves rating/Like/review atomically. Textual reviews appear in the existing Profile Reviews tab; full Watched/Diary presentation remains S6.
- [x] The watched eye toggles only current state without forcing rating/review; unmark preserves diary history and prior logCount.
- [x] Guests receive Sign In / Create Account paths with `returnUrl` and no editable watched/log controls.
- [x] Movie, TV, and episode logs retain full target identity; episode personal state is preloaded without cache leaks.
- [x] Direct ratings imply watched and watchlist removal without rewriting the actual watch date.

**S4 verification (2026-12-19):** 378 backend tests, 293 frontend unit tests, 19 Playwright flows, and both Angular production/Docker builds pass. New coverage includes full and review-less logs, rewatches, tri-state fields, direct-rating side effects, episode identity/cache isolation, title hydration, mobile/error/double-submit behavior, and forced-failure rollback of every write. Real PostgreSQL 18 verification passed for a populated V1–V5 → V6 upgrade (deduplication, dates, metadata fallback, legacy `REVIEW` rows and null-key uniqueness), a second boot, and a fresh empty V1–V6 boot with Hibernate validation.

---

### Step 5 — Letterboxd-Style Detail Pages, Ratings Histogram & Poster Hover Actions ✅

**Goal:** Restructure movie & TV detail pages into Letterboxd’s high-signal 3-column layout and add quick-action overlays to poster cards.

#### Backend
- **Community Ratings Summary Endpoint (public):**
  - `GET /api/ratings/{mediaType}/{tmdbId}/summary` returning:
    - `averageStars` (0.5–5.0, rounded to 1 decimal, `null` if 0 ratings)
    - `totalRatings` (long)
    - `totalWatches` (long, from `REVIEW` + `WATCH` diary entries; `watched_items` contains only current markers and must not be used as an event count)
    - `totalLikes` (long, from `favorite_items`)
    - `distribution`: map of half-star buckets `1..10` → count (for the 10-bar histogram), including zero buckets.
  - **Exact-target rule:** movie/TV queries also require null season/episode keys. TV episode ratings, Likes and diary entries never roll into the parent show summary. The aggregate is public but uncached and never calls TMDB.
- **Batch Personal Hydration:** private `POST /api/personal/batch` accepts at most 50 full targets and returns each target's authoritative `personal` plus nullable `watchlistItemId`, `favoriteItemId` and `ratingId`. Five bulk reads and exact in-memory target matching avoid HTTP/database N+1 and list-page removal walks; no snapshots or TMDB calls are made.
- **Detail Metadata Enrichment:** `MediaDetailsDto` exposes full cast and `crew` grouped in stable order (`Director`, `Writer`, `Creator`, `Cinematography`, `Composer`) with person IDs, `runtimeMinutes`, `spokenLanguages`, `productionCountries`, and nullable `imdbId`. TV uses aggregate credits and `external_ids`; missing metadata remains nullable/empty rather than breaking the page.
- **Reviews List Enrichment:** the existing `GET /api/reviews?mediaType=...&tmdbId=...` collection returns `authorDisplayName`, raw `score` for edit compatibility, display-ready nullable `ratingStars` (`score / 2.0`), `watchedOn`, `rewatch`, `createdAt`, and `body`. Public lists remain `REVIEW`-only.

#### Frontend — Detail Page Layout (`/movies/details/:id` & `/tv/details/:id`)
- **Top Full-Bleed Backdrop:** Tall atmospheric backdrop image with radial/bottom dark fade.
- **3-Column Main Grid:**
  - **Left Column (sticky on desktop):**
    - Clean 2:3 Poster.
    - Compact Kino stats row underneath: Watched count (eye), Liked count (heart) *(+ `⏸️ Phase 4 Hook` for Lists count)*.
    - `Watch Trailer` button (opens existing YouTube modal).
  - **Center Column:**
    - Title, Release Year, and clickable `Directed by <Name>` / `Created by <Name>` (links to `/person/:id`).
    - Italic tagline + synopsis.
    - **Tabbed Metadata Module:** `CAST` | `CREW` | `DETAILS` | `GENRES` (replaces the giant horizontal headshot row; `CAST` shows compact clickable actor name pills with character name tooltip on hover and a `Show All...` toggle).
    - Compact runtime + external `IMDb` / `TMDB` badge links.
    - *(For TV shows only)*: Keep the **Seasons & Episodes** module directly beneath the metadata tabs, adding the **Watched eye** toggle alongside the existing Watchlist `+`, Favorite heart, and 5 half-stars on each episode row.
    - **Reviews Section:** Clean Letterboxd-style review cards (avatar initial, `Review by <username>`, stars, rewatch icon, watched date, body, edit/delete for author). `⏸️ Phase 4 Hook`: Reserve `Reviews from Friends` section above `Recent Reviews`.
    - **Videos & More Like This** below Reviews.
  - **Right Column (Action Panel + Ratings Histogram):**
    - **When Logged In:**
      - Top icon trio: **Watch** (eye), **Like** (heart), **Watchlist** (clock/bookmark) with active accent states.
      - Interactive **Rate** 5 half-star bar (with clear `×` button).
      - Stacked action rows: `Review or log...` (opens `+ LOG` modal), `Add to lists...` *(disabled with "Coming in Phase 4" tooltip)*, `Share` (copies link with toast).
    - **When Logged Out (Guest Mode):**
      - Clean muted panel: **"Sign in to log, rate or review"** button (→ `/login?returnUrl=...`) + secondary **"Create account"** link. Zero editable stars or toggle buttons.
    - **Ratings Histogram Widget:**
      - 10-bar vertical chart (`0.5★` to `5★`) with hover tooltips showing exact count per bucket, plus large average score (`4.2 ★`) and total ratings count. Shows a clean empty state (*"No Kino ratings yet"*) when `totalRatings === 0`.

#### Frontend — Reusable Poster Card (`MediaPosterCardComponent`)
- Dense 2:3 poster with subtle border hover highlight and title tooltip (`Title (Year)`).
- **Hover Quick-Action Overlay (logged-in users only):**
  - Compact bottom-center pill on the poster with: **Watched eye**, **Like heart**, and **`···` popover** (5-star quick rate, `Review or log...`, `Add to watchlist`, disabled `Add to lists...`).
  - Optimistically updates state with rollback on error. Collection owners hydrate visible targets in bounded batches; cards never issue their own requests. Unknown/loading state disables toggles rather than treating it as false, and row IDs are captured before optimistic removal. Shared controls use the same per-target write coordinator.
- **Keyboard & Touch:** Actions appear on hover and `focus-within`; a disclosure popover supports Escape/outside-close and focus restoration, uses the native top layer where available, and does not trigger carousel swipes or poster navigation.
- **Guest Hover:** Clean border highlight + title tooltip only (no broken auth buttons).

#### Acceptance Criteria
- [x] Logged-out visitors see full movie/TV descriptions, cast/crew tabs, trailers, ratings histogram, and public reviews, with a single Sign In CTA in the right Action Panel and no editable controls.
- [x] Logged-in users can Watch, Like, Watchlist, Rate, or open `+ LOG` directly from the right Action Panel or any poster hover overlay.
- [x] Ratings histogram accurately updates after a user submits or changes their rating.

**S5 verification (2026-12-19):** 401 backend tests, 356 frontend unit tests and 27 Playwright flows pass, along with Angular production and Docker builds (only the non-blocking 500 kB initial-bundle warning; the configured error budget is 1 MB). Coverage includes exact-target/episode isolation, diary-versus-marker watch counts, 50/51 batch chunking, row-ID removal, post-log ID revalidation, optimistic rollback, pending-write gates, guest/member layouts, keyboard tabs/popovers and 375px touch flows. Eight summary/batch integration tests also passed on disposable PostgreSQL 18, followed by a fresh V1–V6 Flyway boot with Hibernate validation. No Flyway migration was required for S5.

---

### Step 6 — Profile Overhaul, Diary View & Existing Bug Fixes ✅

**Goal:** Fix the Profile bugs (missing review titles/posters, raw `9.5` score display, exposed email) and align `/profile` with Letterboxd's Profile Overview, Watched grid, Diary, and Reviews layout.

#### Backend — Flyway Migration `V7__profile_overhaul.sql`
- **Like-backed pins:** `profile_pinned_favorites` provides exactly four slots for current MOVIE/TV Likes, with owner/target uniqueness and user/Like delete cascades. Episodes cannot be pinned. `PUT /api/profile/favorites/{slot}` accepts `{favoriteItemId}`, replaces atomically, and rejects a target already pinned in another slot with `409`; DELETE is idempotent and never unlikes. Removing a Like removes its pin in the same transaction.
- **Review-owned snapshots:** `reviews` gains `title`, `subtitle`, `poster_url`, `release_date`, and `vote_average`. New direct reviews and unified `REVIEW`/`WATCH` logs persist the authoritative server-resolved snapshot. Legacy rows backfill from exact-target local rows with null-safe episode matching and deterministic source priority; Flyway never calls TMDB. Bounded local-first/cached fallback remains best-effort for genuinely missing legacy metadata, with an intentional UI placeholder. `watched_on` remains `NOT NULL`.
- **Review DTOs:** `GET /api/reviews/mine` (the existing canonical route) and other review responses expose `title`, `subtitle`, `posterUrl`, `releaseDate`, derived `releaseYear`, full target identity, raw historical `score`, and display-ready `ratingStars`. Private profile/Diary reads also include the current caller's nullable `liked` state. Public and personal Reviews feeds remain `REVIEW`-only.
- **Profile Summary (`GET /api/profile/summary`):** returns `watchedCount`, `watchedThisYearCount`, `watchlistCount`, `likesCount`, `ratingsCount`, `reviewsCount`, current-rating `averageStars` (0.5–5.0, one decimal), zero-filled `ratingDistribution` buckets `1..10`, and exactly four `pinnedFavorites` slots. WATCHED uses current markers; THIS YEAR counts distinct full targets from current markers or any dated diary entry in the current UTC year, so rewatches do not inflate it and unmarked history is retained. Episodes remain separate targets. Email is not part of this payload; the visible leak was removed from the Angular header without changing auth contracts.
- **Diary (`GET /api/diary`):** private, no-store, one-based pagination with optional watched `year` and exact `mediaType=MOVIE|TV|EPISODE`. Dated `REVIEW + WATCH` rows are ordered by `watched_on DESC, created_at DESC, id DESC`; historical scores and current Likes are batched. Public review feeds never include `WATCH`.
- **Watched:** `GET /api/watched` keeps current-marker semantics and adds exact-target, REVIEW-only `hasReview`. Personal state is batch-hydrated once per page instead of queried per row; legacy remote snapshot reconciliation is capped.

#### Frontend — `/profile` Redesign
- **Header:** Avatar circle, username, `Edit Favorites` button, and right-aligned stat counters (`WATCHED`, `THIS YEAR`, `WATCHLIST`, `REVIEWS`) — **no email address displayed**. `⏸️ Phase 4 Hook`: slots for `Following` / `Followers`.
- **Sub-Navigation Tabs:** `Profile` (overview) | `Watched` | `Diary` | `Reviews` | `Watchlist` | `Likes` *(+ `⏸️ Phase 4 Hook` disabled/future tabs: `Lists`, `Network`)*.
- **Overview Tab (`Profile`) — 2-Column Layout:**
  - Left:
    - **FAVORITE FILMS & SHOWS (4 Slots):** 4 large poster slots; clicking an empty slot or edit icon opens a quick picker of the member's current paged Likes to pin/replace a favorite. Unliking a pinned title warns and removes its pin; unpinning never unlikes.
    - **RECENT ACTIVITY:** 4 latest current watched markers with personal stars, current heart, and exact-target review-lines icon underneath. Diary history remains a separate feed.
    - **RECENT REVIEWS:** Latest 2–3 reviews with poster thumbnail, clickable title + year, stars, watched/rewatched date, and review snippet.
  - Right Sidebar:
    - **WATCHLIST** 4-poster collage preview + total count linking to `/watchlist`.
    - **DIARY** compact recent month/day list linking to the Diary tab.
    - **RATINGS** personal 10-bar histogram + `0.5–5.0` average.
- **Watched Tab (replaces old text-only Ratings tab):**
  - Dense poster grid showing each watched title with **personal half-stars**, **heart icon** (if liked), and **review icon** (if reviewed) underneath—plus filters for `Rating`, `Media Type`, `Sort by`.
- **Diary Tab:**
  - Chronological table grouped by **Month / Year** badge on the left, showing Day, mini poster, Title, Release Year, Rating stars, Like heart, Rewatch icon, and Review link.
- **Reviews Tab (Bug Fix):**
  - Each row renders **poster on the left**, clickable **Title + Release Year**, stars, heart, `Watched / Rewatched <date>`, and review text (with edit/delete controls).
- **Watchlist Page (`/watchlist`):**
  - Upgrade to the dense poster grid + right sidebar containing quick **"Add a title"** inline search box (adds directly to watchlist) and existing type/sort controls. The client uses the API's `201` new / `200` existing status for accurate duplicate feedback, including titles absent from the visible page.
- **Rating semantics:** Watched cards use current personal ratings; Diary/Review cards use historical entry scores and current Likes. Form values remain raw `1–10` only in the API/model, while every visible personal rating uses the `0.5–5.0` scale. External scores are explicitly labeled TMDB.

#### Acceptance Criteria
- [x] Profile header no longer shows the user's email address.
- [x] Profile average score and all review/rating badges use the `0.5–5.0` scale consistently.
- [x] Reviews tab displays a poster thumbnail (or intentional unavailable-poster placeholder) and clickable title on every review card.
- [x] Users can pin/remove up to 4 current Likes, view their current-marker Watched poster grid, and inspect their chronological mixed-type Diary.
- [x] Watchlist supports dense browsing and inline add with accurate new/existing feedback; private routes and exact episode links remain intact.

**S6 verification (2026-12-19):** 434 backend tests, 381 frontend unit tests and 31 Playwright flows pass, along with Angular production and Docker builds. The production build retains only the non-blocking initial-bundle warning (506.15 kB against the 500 kB warning budget; the configured error budget is 1 MB). Fresh V1–V7 PostgreSQL 18 boot passed twice with Hibernate validation. A populated V6 → V7 upgrade passed with zero exact-target review-backfill mismatches, distinct episode/parent metadata, `watched_on NOT NULL`, and verified pin slot, uniqueness, and Like-delete cascade constraints. Coverage includes review snapshot writes/fallback, robust distinct yearly counts, current versus historical ratings, mixed Diary ordering/filtering/privacy, batch Watched state, pin ownership/replacement/cleanup, 200/201 Watchlist duplicates, keyboard tabs, guest return URLs and 375px layouts.

---

### Step 7 — Person Page Progress Widget & End-to-End Verification ✅

**Goal:** Bring the Person page up to Letterboxd parity and verify the full stack from a clean, isolated database.

#### Backend
- **Full public filmography:** `GET /api/person/{id}` now returns all unique cast **and crew** credits rather than the former top 50 cast rows. Credits aggregate by `mediaType + TMDB ID`, merge `CAST`/`CREW` roles and popularity, preserve the first cast character, and use deterministic date/popularity/title/media/ID ordering. The endpoint remains completely user-agnostic.
- **Private watched check:** `POST /api/watched/check` accepts `{mediaType: MOVIE|TV, tmdbIds[]}` with 1–500 distinct positive IDs and returns `{mediaType, watchedTmdbIds[]}`. It is authenticated, no-store, uses one exact user/type/ID query with null season/episode keys, and performs no TMDB or other personal-state lookups. Parent markers count; episode markers, Diary-only history, other users, and the other media type never leak into the result.

#### Frontend — `/person/:id`
- **Independent URL filters:** `role=all|actor|director`, `mediaType=ALL|MOVIE|TV`, and `sortBy=popularity|releaseDate`. Actor matches cast roles; Director matches only the exact Director job. Filters compose, restore through back/forward/reload, and never refetch public details.
- **Full-set progress:** the initial grid renders 50 cards with Show more increments, while counts and progress use every filtered unique title. `POST /api/watched/check` runs once for the full filmography in sequential 500-ID chunks and is reused across filters. **You've watched X of Y · Z%** uses current parent markers only; unmarking decreases it, rewatches and Diary-only rows do not inflate it, and episodes never roll into a parent show. Guests make no private request, and loading/failure never becomes a false watched state.
- **2-column layout:** filmography filters/grid on the left; portrait, identity, expandable biography, TMDB link, canonical filtered-URL Share, and accessible progress on the right. Mobile stacks identity first. Shared cards expose read-only watched indicators without per-card personal hydration.
- **Mobile navigation:** both auth states use five bottom items—Home, Films, Shows, Search, Profile/Sign In. Watchlist remains in the account menu and Profile. The account menu now supports touch/click, `aria-expanded`/`aria-controls`, Escape, outside-close, focus restoration, and close-on-navigation.
- **Cold-start optimization:** independent landing trending calls and hero metadata calls run concurrently. Meaningful landing headline/CTA/feature content renders before the API responds; only popular titles carry loading/error states, and the decorative backdrop uses a CSS pseudo-element rather than delaying meaningful content.

#### Final Verification Checklist
- [x] Isolated clean Compose project and disposable volume applied V1–V7 with zero failures; a forced second backend boot passed without rerunning migrations. The development volume was not touched.
- [x] Guest E2E flow: `/` landing → popular poster → read-only details → inline search → `/films` Genre + Year → Sign In CTA.
- [x] Member E2E flow: register/login → **Review or log...** → auto-watched + Watchlist removal → Top 4 pin → Profile Overview/Watched/Diary/Reviews → Person progress and filters.
- [x] Mobile checks at 375px: five-item navigation, account menu, inline search, Person stacking, detail columns, and **Review or log...** modal.
- [x] Real PostgreSQL/API checks confirmed anonymous `401`, no-store, user and movie/TV isolation, parent-versus-episode behavior, Diary-only exclusion, and unmark updates.
- [x] Mobile Lighthouse: **84 performance, 96 accessibility, 100 best practices, 92 SEO**, exceeding the ≥80 performance target.

**S7 verification (2026-12-19):** 450 backend tests, 397 frontend unit tests and 38 Playwright flows pass, along with Angular production and Docker builds. Production is 501.77 kB and Docker is 501.73 kB; only the non-blocking 500 kB warning remains (the configured error budget is 1 MB). Real clean-stack registration and watched-check requests passed against PostgreSQL 18. The disposable QA containers and volume were removed after verification.

---

## 4. Phase 4 Plug-In Map (Future Features — Do Not Implement Now)

When Phase 3.5 is merged, Phase 4 plugs directly into the UI hooks created above without another layout rewrite:

| Phase 4 Deliverable | Roadmap Weeks | Plug-in Point Prepared in Phase 3.5 |
|---------------------|---------------|---------------------------------------|
| Public Profiles (`/u/:username`) & Follow System | W21–W23 | Email already removed from Profile header; stats row has space for Following/Followers; `Network` tab slot reserved |
| Activity Feed (`New from Friends`, `Activity from Friends`) | W24–W25 | Reserved top row on logged-in `/` Home and `Reviews from Friends` section on Detail pages |
| Custom Lists & Collections | W28–W29 | `Lists` navbar link & `/lists` route ready; `Add to lists...` disabled item ready in Action Panel & poster hover menu |
| Review Likes, Comments & Tags | Backlog | Footer row on Review cards & `Tags` slot in `+ LOG` modal |
