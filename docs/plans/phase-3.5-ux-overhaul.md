
# 🎬 Kino — Phase 3.5: Letterboxd UX & Public Discovery Overhaul

> **Document version:** 1.0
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
4. **Preserve Existing Quality Bars:** Every step ships vertically with Flyway migrations (starting at `V6__`), JUnit 5 / `@WebMvcTest` backend tests, Vitest unit tests, and updated Playwright E2E coverage.

---

## 2. Step-by-Step Execution Plan

| Step | Focus | Primary Deliverables | Status |
|------|-------|----------------------|--------|
| **S1** | Public Access, Auth Boundaries & Navbar Overhaul | Public read routes/endpoints, dual-state Letterboxd navbar (guest vs logged-in), inline autocomplete search bar, `/lists` placeholder, CORS config for `kino.riste-gjorgjiev.dev` | ✅ |
| **S2** | Public Landing Page & Logged-In Home Split | Cinematic landing page at `/` for guests (live popular backdrop, CTA, 5–6 popular titles, feature showcase); streamlined logged-in Home with Phase 4 social slots marked | ✅ |
| **S3** | Server-Side Browse Hub (`/films` & `/shows`) | TMDB `/discover` & `/trending` backend integration; single-page Letterboxd Browse hub with Year/Decade, Rating, Popular (week/month/all-time), Genre filters + inline search bar; ditch navbar dropdowns | ✅ |
| **S4** | Watched Primitive & Unified `+ LOG` Modal | `V6` Flyway migration (`watched_items`), auto-watched/watchlist-removal rules, global `+ LOG` modal (search title, watched date, rewatch flag, half-star rating, like, review) | ⬜ |
| **S5** | Letterboxd-Style Detail Pages & Ratings Histogram | Full-bleed backdrop, 3-column layout, compact right-hand Action Panel (guest CTA vs member controls), tabbed `Cast | Crew | Details | Genres`, community ratings histogram, poster hover quick-actions | ⬜ |
| **S6** | Profile Overhaul, Diary View & Bug Fixes | `V7` Flyway migration (`profile_pinned_favorites` 4 slots), fix missing title/poster on Reviews tab, convert Ratings/Watched to dense poster grids, remove email from header, add Diary tab & profile histogram | ⬜ |
| **S7** | Person Page Progress & Final QA Pass | Watched completion widget (`You've watched X of Y · Z%`) + role/media filter on `/person/:id`, mobile nav alignment, clean `docker compose down -v` migration check & E2E pass | ⬜ |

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

### Step 4 — Watched Primitive & Unified `+ LOG` Modal ⬜

**Goal:** Introduce the foundational *Watched* state and Letterboxd's single-modal logging workflow.

#### Backend — Flyway Migration `V6__create_watched_items.sql`
```sql
CREATE TABLE watched_items (
    id              BIGSERIAL PRIMARY KEY,
    user_id         BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    media_type      VARCHAR(16) NOT NULL, -- MOVIE, TV, EPISODE
    tmdb_id         INTEGER NOT NULL,
    season_number   INTEGER,              -- nullable, for EPISODE
    episode_number  INTEGER,              -- nullable, for EPISODE
    title_snapshot  VARCHAR(255) NOT NULL,
    poster_path     VARCHAR(255),
    release_year    INTEGER,
    watched_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE NULLS NOT DISTINCT (user_id, media_type, tmdb_id, season_number, episode_number)
);
CREATE INDEX idx_watched_user_type ON watched_items (user_id, media_type, watched_at DESC);
```
*(Also backfill `watched_items` in `V6` from existing `ratings` and `reviews` rows so current users don't lose watched history.)*

- **Watched Endpoints (auth required):**
  - `PUT /api/watched` (idempotent mark watched; optional `removeFromWatchlist=true` default behavior).
  - `DELETE /api/watched/{mediaType}/{tmdbId}` (unmark watched).
  - `GET /api/watched` (paged, filterable by `mediaType`, `minRating`, `decade`, `sortBy`).
- **Unified Log Endpoint (auth required):**
  - `POST /api/logs` — atomic transactional endpoint accepting:
    `{ mediaType, tmdbId, title, posterPath, releaseYear, watchedOn (LocalDate, optional), rewatch (boolean), rating (1..10, optional), favorite (boolean, optional), reviewBody (String, optional) }`
  - Inside one `@Transactional` service call:
    1. Upserts `watched_items`.
    2. Removes from `watchlist_items` if present.
    3. Upserts `ratings` if `rating != null`.
    4. Upserts/removes `favorite_items` if `favorite != null`.
    5. Inserts a dated entry in `reviews` (acting as the Diary/Log entry) whenever `watchedOn != null` or `reviewBody` is non-blank.
- **Detail Personal State:** Extend `personal` DTO on movie/TV/episode detail responses to include `watched: boolean` and `logCount: int`.
- **Rating side-effect:** Rating a title directly via `PUT /api/ratings` also upserts `watched_items` and removes it from `watchlist_items` (matching Letterboxd).

#### Frontend
- **Global `+ LOG` Modal Component (`LogModalComponent`):**
  - Opened from any detail page or poster hover menu **`Review or log...`** (opens directly to step 2 pre-filled with that title's poster, title, year, and current favorite/rating state). No navbar **`+ LOG`** button is used.
  - Form fields:
    - Checkbox: `Watched on` + date picker (defaults to today).
    - Checkbox: `I've watched this before` (auto-checked if `personal.watched === true`).
    - Textarea: `Add a review...` (optional — users can log a watch without writing a review).
    - Interactive half-star Rating control (`0.5` to `5.0`) + Like heart toggle.
    - `Save` button calling `POST /api/logs`, then refreshing local personal state & watchlist badge count.
  - `⏸️ Phase 4 Hook`: Leave clean space next to Rating/Like for `Tags` input (future).

#### Acceptance Criteria
- [ ] Logging a title via `+ LOG` marks it watched, removes it from Watchlist (updating navbar badge), saves rating/favorite/review atomically, and appears in Profile/Diary.
- [ ] Clicking the Watched eye toggles watched status without forcing a rating or review.
- [ ] Unauthenticated click on any log/watch/rate control redirects or prompts Sign In with `returnUrl`.

---

### Step 5 — Letterboxd-Style Detail Pages, Ratings Histogram & Poster Hover Actions ⬜

**Goal:** Restructure movie & TV detail pages into Letterboxd’s high-signal 3-column layout and add quick-action overlays to poster cards.

#### Backend
- **Community Ratings Summary Endpoint (public):**
  - `GET /api/ratings/{mediaType}/{tmdbId}/summary` returning:
    - `averageStars` (0.5–5.0, rounded to 1 decimal, `null` if 0 ratings)
    - `totalRatings` (long)
    - `totalWatches` (long, from `watched_items`)
    - `totalLikes` (long, from `favorite_items`)
    - `distribution`: map of half-star buckets `1..10` → count (for the 10-bar histogram).
- **Detail Metadata Enrichment:** Ensure `MediaDetailsDto` exposes `crew` grouped by key roles (`Director`, `Writer`, `Creator`, `Cinematography`, `Composer`), `runtime`, `spokenLanguages`, `productionCountries`, and `imdbId` (for external IMDb/TMDB links).
- **Reviews List Enrichment:** Ensure `GET /api/reviews/{mediaType}/{tmdbId}` returns author username, rating (converted to `0.5–5.0`), `watchedOn`, `rewatch`, `createdAt`, and `body`.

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
  - Optimistically updates state with rollback on error.
- **Guest Hover:** Clean border highlight + title tooltip only (no broken auth buttons).

#### Acceptance Criteria
- [ ] Logged-out visitors see full movie/TV descriptions, cast/crew tabs, trailers, ratings histogram, and public reviews, with a single Sign In CTA in the right Action Panel and no editable controls.
- [ ] Logged-in users can Watch, Like, Watchlist, Rate, or open `+ LOG` directly from the right Action Panel or any poster hover overlay.
- [ ] Ratings histogram accurately updates after a user submits or changes their rating.

---

### Step 6 — Profile Overhaul, Diary View & Existing Bug Fixes ⬜

**Goal:** Fix the current Profile bugs (missing review titles/posters, `9.5` score mismatch, exposed email) and align `/profile` with Letterboxd's Profile Overview, Watched grid, Diary, and Reviews layout.

#### Backend — Flyway Migration `V7__create_profile_favorites.sql`
```sql
CREATE TABLE profile_pinned_favorites (
    user_id         BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    slot_position   SMALLINT NOT NULL CHECK (slot_position BETWEEN 1 AND 4),
    media_type      VARCHAR(16) NOT NULL,
    tmdb_id         INTEGER NOT NULL,
    title_snapshot  VARCHAR(255) NOT NULL,
    poster_path     VARCHAR(255),
    release_year    INTEGER,
    PRIMARY KEY (user_id, slot_position),
    UNIQUE (user_id, media_type, tmdb_id)
);
```
- **Bug Fix — Reviews DTO:** Ensure `GET /api/reviews/me` (and all review responses) includes `title`, `posterPath`, `releaseYear`, `mediaType`, and `tmdbId` from stored snapshots so review cards always display the poster and clickable title.
- **Profile Summary Endpoint (`GET /api/profile/summary`):**
  - Return `watchedCount`, `watchedThisYearCount`, `watchlistCount`, `likesCount`, `ratingsCount`, `reviewsCount`, `averageStars` (`0.5–5.0` scale, **not** `1–10`), `ratingDistribution` (buckets `1..10`), and `pinnedFavorites` (up to 4 slots).
  - Do **not** include `email` in the profile summary payload (serve `email` only from `/api/auth/me` for account settings).
- **Pinned Favorites Endpoint:** `PUT /api/profile/favorites/{slot}` and `DELETE /api/profile/favorites/{slot}` (slots `1..4`).
- **Diary Endpoint:** `GET /api/diary` returning paginated dated entries from `reviews` ordered by `watched_on DESC, created_at DESC`, filterable by `year` and `mediaType`.

#### Frontend — `/profile` Redesign
- **Header:** Avatar circle, username, `Edit Favorites` button, and right-aligned stat counters (`WATCHED`, `THIS YEAR`, `WATCHLIST`, `REVIEWS`) — **no email address displayed**. `⏸️ Phase 4 Hook`: slots for `Following` / `Followers`.
- **Sub-Navigation Tabs:** `Profile` (overview) | `Watched` | `Diary` | `Reviews` | `Watchlist` | `Likes` *(+ `⏸️ Phase 4 Hook` disabled/future tabs: `Lists`, `Network`)*.
- **Overview Tab (`Profile`) — 2-Column Layout:**
  - Left:
    - **FAVORITE FILMS & SHOWS (4 Slots):** 4 large poster slots; clicking an empty slot or edit icon opens a quick title picker to pin/replace a favorite.
    - **RECENT ACTIVITY:** 4 latest logged/watched posters with personal stars, heart, and review-lines icon underneath.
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
  - Upgrade to the dense poster grid + right sidebar containing quick **"Add a title"** inline search box (adds directly to watchlist) and existing type/sort controls.

#### Acceptance Criteria
- [ ] Profile header no longer shows the user's email address.
- [ ] Profile average score and all review/rating badges use the `0.5–5.0` scale consistently.
- [ ] Reviews tab displays poster thumbnail and clickable title on every review card.
- [ ] Users can pin/remove up to 4 favorites, view their Watched poster grid, and inspect their chronological Diary.

---

### Step 7 — Person Page Progress Widget & End-to-End Verification ⬜

**Goal:** Bring the Person page up to Letterboxd parity and verify the full stack from a clean database.

#### Backend
- **Person Watched Progress:** On `GET /api/person/{id}` (when authenticated), include `watchedTmdbIds` (list of TMDB movie/TV IDs from this person's credits that exist in the user's `watched_items`), or expose `POST /api/watched/check` accepting `{ mediaType, tmdbIds[] }` so the frontend can compute progress cleanly without bloating TMDB cache entries. *(Using a lightweight `POST /api/watched/check` keeps `/api/person/{id}` 100% user-agnostic and cacheable!)*

#### Frontend — `/person/:id`
- **2-Column Letterboxd Layout:**
  - Left (main): Role/Media filter bar (`All`, `Actor`, `Director`, `Movies`, `TV`) + Sort (`Popularity`, `Release Date`) + dense poster grid (using the shared `MediaPosterCardComponent` with subtle watched indicator).
  - Right (sidebar): Portrait, compact expandable Biography, birth info, TMDB link, Share button, and (when logged in) the **"You've watched X of Y (Z%)"** progress bar calculated against the active filter.

#### Final Verification Checklist
- [ ] Fresh DB wipe & boot: `docker compose down -v && docker compose up -d --build` applies `V1`–`V7` cleanly with zero Flyway errors.
- [ ] Guest E2E flow (Playwright): `/` landing → click popular poster → view details read-only → use navbar inline search → browse `/films` with Genre + Year filter → click `Sign In` CTA.
- [ ] Member E2E flow (Playwright): register/login → `+ LOG` a film → verify auto-watched + removed from watchlist → pin to Top 4 Favorites → verify Profile Overview, Watched grid, Diary, Reviews (with poster & title), and Person page `% watched`.
- [ ] Mobile viewport check: navbar, inline search dropdown, 3-column detail page stacking cleanly, and `+ LOG` modal usability at `375px` width.

---

## 4. Phase 4 Plug-In Map (Future Features — Do Not Implement Now)

When Phase 3.5 is merged, Phase 4 plugs directly into the UI hooks created above without another layout rewrite:

| Phase 4 Deliverable | Roadmap Weeks | Plug-in Point Prepared in Phase 3.5 |
|---------------------|---------------|---------------------------------------|
| Public Profiles (`/u/:username`) & Follow System | W21–W23 | Email already removed from Profile header; stats row has space for Following/Followers; `Network` tab slot reserved |
| Activity Feed (`New from Friends`, `Activity from Friends`) | W24–W25 | Reserved top row on logged-in `/` Home and `Reviews from Friends` section on Detail pages |
| Custom Lists & Collections | W28–W29 | `Lists` navbar link & `/lists` route ready; `Add to lists...` disabled item ready in Action Panel & poster hover menu |
| Review Likes, Comments & Tags | Backlog | Footer row on Review cards & `Tags` slot in `+ LOG` modal |
