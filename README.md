# 🎬 Kino – Movie & TV Discovery App

**Kino** is a full-stack web application for discovering **Movies** and **TV shows**, inspired by platforms like **TMDB** and **Letterboxd**.
It uses **Spring Boot (Java)** for the backend and **Angular** for the frontend, with all media data powered by the **TMDB API**.

## 🌐 Live Demo

**Frontend:** https://kino.riste-gjorgjiev.dev/ (Cloudflare Pages)
**Backend:** https://api-kino.riste-gjorgjiev.dev (Oracle Cloud VM, Docker)

> The backend is a small, always-on container on an Oracle Cloud VM. See [docs/RUNNING.md](docs/RUNNING.md#deployed-environments) for how it is deployed.

## 🛠 Tech Stack

**Backend**
- Java 21
- Spring Boot 4.0.2
- Spring Web (RestClient)
- Jackson (JSON mapping)
- Caffeine (caching)
- Bean Validation
- TMDB API
- JUnit 5 + Mockito

**Frontend**
- Angular 21 (standalone components)
- Angular Router
- HttpClient + RxJS
- Vitest

## ✅ Implemented Features

**Backend**
- PostgreSQL + Flyway persistence for users, refresh tokens, watchlist, favorites, ratings, reviews and current watched markers; JWT auth
- V6 watched/diary model: idempotent watched markers, review-less `WATCH` diary entries, public `REVIEW` entries, legacy backfill and atomic `POST /api/logs`
- Public exact-target community summaries (`GET /api/ratings/{mediaType}/{tmdbId}/summary`) with half-star distribution, average, diary-based watch counts and Likes; TV episode activity is excluded from show totals
- Private 50-target batch personal hydration (`POST /api/personal/batch`) with authoritative state and watchlist/favorite/rating row IDs, without TMDB calls or viewer data in public caches
- Episode-aware personal state (`watched`, `logCount`, watchlist, favorite and rating) with viewer-specific enrichment outside public TMDB caches
- Full detail metadata: complete cast, grouped crew with person links, languages, production countries and movie/TV IMDb identifiers (TV via external IDs)
- TMDB API client abstraction (`TmdbClient`)
- Unified API DTOs — no TMDB leakage to the frontend
- Film & TV endpoints: trending, popular, top-rated, upcoming (films), on-the-air (TV)
- Discover Browse Hub with genre/year/decade/TMDB rating/popular-window filters, normalized caching, and legacy bookmark aliases
- Home endpoints: cached public landing content and private, deduplicated rating/review activity
- Public recent-review feed with six unique titles
- Search: films, TV, people, and multi (all)
- Media details: overview, genres, runtime/status, directors (films), creators (TV), cast, trailers/videos, keywords, and merged recommendations + similar titles
- TV seasons: season list, season details and episode list endpoints
- Filtering by year range and sorting by rating/date/title, with pagination
- Server-side image URL resolution
- Caffeine caching and a global exception handler
- Environment-based configuration (`.env`, `application.properties`)

**Frontend**
- Split home: cinematic guest landing with popular titles and CTAs; member home with weekly trends and unique recent activity
- Browse Hub (`/films`, `/shows`) with server-side filters, accessible filter pills, weekly hero, recent reviews, and URL-driven pagination
- Filter & sort controls with URL synchronisation
- Search page with All / Films / TV tabs and per-tab pagination
- Letterboxd-style details: full-bleed backdrop, responsive three-column grid, sticky poster/community stats, linked credits, accessible Cast/Crew/Details/Genres tabs, external links, and a public 10-bar ratings histogram
- Guest read-only action panel and member Watch/Like/Watchlist/Rate/Clear/Log/Share controls backed by shared hydrated state and optimistic rollback
- TV details season selector and episode guide (episode codes, air dates, runtimes, ratings)
- Watchlist page (`/watchlist`) with type filter, sorting, pagination and removal; nav entry with saved count
- Favorites (heart toggle) and 1–10 ratings shown as five half-stars, on details pages and episode rows; direct ratings also mark watched and remove from Watchlist
- Watched eye toggles and a root **Review or log...** modal with title search, watched date, rewatch, half-star rating, Like and optional review; movie/TV/episode personal state and navbar counts stay synchronized
- Reusable poster quick-actions with batch-hydrated active states, quick rating, Like/Watch/Watchlist, root log handoff, keyboard/touch popovers and optimistic rollback
- Review log on details pages: many dated entries per title with optional score and rewatch flag; review-less diary entries stay out of public review feeds
- Private profile page with activity counts and watchlist / favorites / ratings / reviews tabs
- Loading / empty / error states on every page
- Responsive layout

## 📂 Project Structure

```
Kino/
├── kino-backend/                 # Spring Boot API
│   └── src/main/java/mk/ukim/finki/wp/kino/
│       ├── controller/           # REST endpoints
│       ├── service/              # mapping, filtering, enrichment, caching
│       ├── tmdb/TmdbClient.java  # TMDB HTTP client
│       ├── dto/api/              # public API models
│       ├── dto/tmdb/             # internal TMDB models
│       ├── config/               # CORS, cache, RestClient, logging
│       ├── watched/              # current watched markers and paged history
│       ├── logs/                 # atomic unified logging
│       ├── personal/             # viewer-specific state and hydration
│       └── exception/            # global error handling
│
├── kino-frontend/                # Angular SPA
│   └── src/app/
│       ├── pages/                # home, media-list-page, search, details
│       ├── shared/               # media-card, media-carousel, filter-controls,
│       │                         # video-*, keyword-section, trailer-modal,
│       │                         # season-episode-guide, detail-metadata-tabs,
│       │                         # detail-action-panel, ratings-histogram,
│       │                         # media-poster-card
│       ├── core/models/          # DTOs mirroring the backend API
│       ├── core/watched/         # watched state and APIs
│       ├── core/logs/            # atomic log API and root modal state
│       ├── core/personal/        # batch viewer-state hydration and write coordination
│       ├── core/ratings/         # personal ratings and public community summaries
│       ├── kino-api.service.ts   # HttpClient wrapper
│       └── app.routes.ts
│
├── .github/workflows/            # backend image build + Oracle Cloud deploy
├── docs/                         # roadmap, architecture, weekly history, devops
├── docker-compose.yml            # local full stack
└── docker-compose.prod.yml       # production backend (Oracle VM)
```

## 🔐 Environment Variables

Copy the template and add your TMDB key:

```bash
cp .env.example .env
```

```
TMDB_API_KEY=your_tmdb_api_key
```

Get a key from https://www.themoviedb.org/settings/api. `.env` is gitignored — never commit real keys.

## ▶️ Running the Project

See **[docs/RUNNING.md](docs/RUNNING.md)** for full instructions (local dev, tests, and Docker Compose).

Quick version:

```bash
# Backend
cd kino-backend && ./mvnw spring-boot:run     # http://localhost:8080

# Frontend
cd kino-frontend && npm install && npm start  # http://localhost:4200

# Or everything with Docker
docker compose up -d --build
```

## 🧪 Running Tests

```bash
cd kino-backend && ./mvnw test                # backend
cd kino-frontend && npm test -- --watch=false # frontend
cd kino-frontend && npm run test:e2e          # Playwright smoke test (mocked API)
```

Backend tests are hermetic and do not require a TMDB key. The E2E suite mocks the API, so it does not need the backend or a key either.

## 📚 Documentation

- [docs/README.md](docs/README.md) — documentation index
- [docs/ROADMAP.md](docs/ROADMAP.md) — progression plan and current status
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — how the code is organised
- [docs/RUNNING.md](docs/RUNNING.md) — run, test & deploy guide
- [docs/plans/backlog.md](docs/plans/backlog.md) — known issues & deferred work
- [CHANGELOG.md](CHANGELOG.md) — notable changes

## 📌 Notes

- The project intentionally separates TMDB DTOs from API DTOs to keep the frontend independent of TMDB's data format.
- JWT authentication guards writes and private reads; accounts, sessions, saved titles, ratings, reviews, diary entries and current watched markers live in PostgreSQL. Public discovery and exact-target community summaries remain anonymous, with `personal: null` for guests. Batch personal hydration is private and never stored in public TMDB caches.

## 📄 License

[MIT](LICENSE)
