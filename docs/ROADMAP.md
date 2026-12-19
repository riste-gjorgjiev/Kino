# 🎬 Kino — Roadmap

> **Document version:** 2.1
> **Last updated:** 2026-12-19
> **Status:** Living document
>
> Status markers used below: ✅ Done · 🚧 In progress · ⬜ Not started · ⏸️ Deferred (see the [docs index](README.md))

---

## 1. Executive Summary

**Kino** is a full-stack movie and TV discovery application built with **Spring Boot (Java 21)** and **Angular 21**. It currently provides a clean, TMDB-powered browsing experience with trending, popular, top-rated, and upcoming content, plus search, detail pages, and TV season/episode guides.

This plan outlines a pragmatic, incremental roadmap to evolve Kino from a functional MVP into a feature-rich, production-ready platform. The roadmap is divided into **short-term**, **mid-term**, and **long-term** phases, with realistic deadlines assuming a **small part-time team (1–2 developers)** working roughly 10–15 hours per week.

---

## 2. Current State Assessment

### 2.1 Strengths
- Clean layered architecture (controller → service → TMDB client).
- Proper separation between internal TMDB DTOs and public API DTOs.
- Server-side Caffeine caching for TMDB responses.
- Modern Angular standalone components and SPA routing.
- Docker support for both backend and frontend.
- Good code organization and consistent naming.

### 2.2 Weaknesses & Technical Debt
- ~~**No automated tests** beyond basic context/component creation tests.~~ ✅ Resolved — backend (JUnit 5 + Mockito), frontend (Vitest) and Playwright E2E suites exist.
- ~~**No input validation** on REST endpoints.~~ ✅ Resolved — Bean Validation on controllers.
- ~~**Hardcoded CORS** origin.~~ ✅ Resolved — origins externalised to `KINO_CORS_ALLOWED_ORIGINS` (`kino.cors.allowed-origins`).
- ~~**No structured logging** or application monitoring.~~ ✅ Resolved — `LoggingFilter` + SLF4J.
- **No retry/circuit-breaker logic** for TMDB API failures. ⬜ (Phase 5)
- **No rate limiting** or quota protection for TMDB calls. ⬜ (Phase 5)
- **No API documentation** (Swagger/OpenAPI). ⬜
- ~~**No database** — all data is transient and fetched from TMDB.~~ ✅ Resolved — PostgreSQL + Flyway + Spring Data JPA (W11–W12).
- ~~**No personal lists.**~~ ✅ Watchlist, favorites, ratings, reviews and the profile page shipped (W13–W20); Phase 3.5 S4 added current watched markers and append-only diary logging.
- ~~**No authentication/authorization** infrastructure.~~ ✅ Resolved — JWT auth (register/login/refresh/logout/me) with rotating refresh tokens (W11–W12). Email verification, password reset and login rate limiting remain open.

### 2.3 External Dependencies
- **TMDB API v3** is the sole data source.
- Requires a personal TMDB API key.

---

## 3. Strategic Pillars

All future work should align with these pillars:

1. **User Experience First** — every feature must improve discovery, navigation, or personalization.
2. **Architecture Before Features** — invest in testing, observability, and security before adding heavy social features.
3. **Incremental Delivery** — ship small, vertical slices that are testable and deployable.
4. **Data Independence** — reduce direct TMDB leakage and prepare for a future local database.
5. **Performance & Reliability** — cache smarter, fail gracefully, and monitor health.

---

## 4. Roadmap

### Phase 1 — Foundation & Polish (Weeks 1–4) ✅ Done
**Goal:** Stabilize the codebase, close technical debt, and add the quick-win features already listed in the README.

| Week | Focus | Deliverables |
|------|-------|--------------|
| **W1** ✅ | Testing & Quality | Add unit tests for `MovieService`, `TvService`, `SearchService`, and `TmdbClient`. Add controller integration tests with `@WebMvcTest`. Target: ≥60% backend coverage. |
| **W2** ✅ | Validation & Configuration | Add Bean Validation on endpoints; externalize CORS origins to `application.properties`; add global logging with SLF4J. |
| **W3** ✅ | Sorting & Filtering | Backend: add `sortBy`, `yearFrom`, `yearTo` query params to list endpoints. Frontend: add sort/filter controls on media list and search pages. |
| **W4** ✅ | UI Polish | Loading/empty/error states, responsive grid improvements, front-page horizontal carousels, reusable media card. |

**Milestone:** A more robust, tested, and polished MVP ready for public demo.

**Deadline:** End of Week 4 (approximately **1 month** from start).

Phase 1 is complete. See [weekly/week3-sorting-filtering.md](weekly/week3-sorting-filtering.md) and [weekly/week4-summary.md](weekly/week4-summary.md).
---

### Phase 2 — Richer Media Experience (Weeks 5–10) ✅ Done
**Goal:** Deepen content discovery with trailers, additional metadata, and TV season support.

| Week | Focus | Deliverables |
|------|-------|--------------|
| **W5** ✅ | Trailers & Videos | Integrate TMDB `/videos` endpoint; expose video list in `MediaDetailsDto`; add YouTube embed modal on details page. |
| **W6** ✅ | Keywords & Recommendations | Add keywords, similar titles, and TMDB recommendations to details page. |
| **W7–W8** ✅ | TV Seasons & Episodes | Season list, season details and episode list endpoints; frontend season selector and episode guide. |
| **W9** ✅ | Person Details | Add person/actor detail pages with filmography. |
| **W10** ✅ | Responsive & Animation Polish | CSS transitions, carousel touch support, mobile navigation overhaul (bottom tab bar), lazy-loaded routes. |

**Milestone:** Kino becomes a credible TMDB-style discovery experience.

**Deadline:** End of Week 10 (approximately **2.5 months** from start).

W5–W10 are complete — see [weekly/week5-trailers.md](weekly/week5-trailers.md), [weekly/week6-keywords-recommendations.md](weekly/week6-keywords-recommendations.md), [weekly/week7-8-tv-seasons-episodes.md](weekly/week7-8-tv-seasons-episodes.md), [weekly/week9-person-details.md](weekly/week9-person-details.md), and [weekly/week10-responsive-animation.md](weekly/week10-responsive-animation.md). Phase 2 is complete; the next phase is **Phase 3 — User Accounts & Personalization (W11–W20)**.

---

### Phase 3 — User Accounts & Personalization (Weeks 11–20) ✅ Done
**Goal:** Introduce persistence, authentication, and user-owned data.

| Week | Focus | Deliverables |
|------|-------|--------------|
| **W11–W12** ✅ | Database & Auth Infrastructure | PostgreSQL + Flyway + Spring Data JPA; JWT auth (register / login / refresh / logout / me); guarded API surface; frontend auth foundation (token storage, interceptor with single-flight refresh, guards, login/register pages, account menu). |
| **W13** ✅ | Watchlist (backend + save UI) | `watchlist_items` table with snapshots; idempotent save/remove/list endpoints for movies, TV shows and episodes; `personal.inWatchlist` on details; save toggles on details pages and episode rows. |
| **W14** ✅ | Watchlist page | `/watchlist` view with type filter, sorting and removal; nav entry with saved count (`GET /api/watchlist/count`). |
| **W15–W16** ✅ | Favorites & Ratings | `favorite_items` and `ratings` tables; idempotent favorite and 1–10 rating endpoints; `personal` now includes favorite and rating; heart toggle and five half-star control on details and episode rows. |
| **W17–W18** ✅ | Reviews | `reviews` log table (many dated entries per title, optional 1–10 score, rewatch flag); create/edit/delete with author-only 403; review list + average on detail pages. |
| **W19–W20** ✅ | User Profile & Activity | Private `/profile` with counts (`GET /api/profile/summary`) and four tabs (watchlist, favorites, ratings, reviews) paged from the existing endpoints. |

W11–W12 are complete — see [weekly/week11-12-database-auth.md](weekly/week11-12-database-auth.md). W13 (watchlist backend + save UI) is complete — see [weekly/week13-watchlist.md](weekly/week13-watchlist.md). W14 (watchlist page) is complete — see [weekly/week14-watchlist-page.md](weekly/week14-watchlist-page.md). W15–W16 (favorites & ratings) are complete — see [weekly/week15-16-favorites-ratings.md](weekly/week15-16-favorites-ratings.md). W17–W18 (reviews) are complete — see [weekly/week17-18-reviews.md](weekly/week17-18-reviews.md). W19–W20 (profile & activity) complete the phase — see [weekly/week19-20-profile.md](weekly/week19-20-profile.md). **Phase 3 is done**; next is Phase 4 — Social & Discovery Intelligence.

**Milestone:** Kino transitions from a discovery app to a personal tracking app. **Reached.**

**Deadline:** End of Week 20 (approximately **5 months** from start).


### Phase 3.5 — UX & Public Discovery Overhaul (Steps 3.5.1–3.5.7) 🚧 In progress
**Goal:** Reframe Kino into a Letterboxd-style public-first discovery and logging platform on `kino.riste-gjorgjiev.dev` before starting social features.
**Detailed Execution Plan:** See [plans/phase-3.5-ux-overhaul.md](plans/phase-3.5-ux-overhaul.md).
**Progress:** S1 (public access, auth boundaries and navbar), S2 (public landing page and logged-in home split), S3 (server-side Browse Hub), S4 (watched primitive and unified log modal), S5 (Letterboxd-style detail pages, community ratings histogram and poster quick-actions), and S6 (Profile Overhaul, pinned Likes, review snapshots, dense Watched grid and chronological Diary) are complete; next is S7 (Person Page Progress & Final QA).

### Phase 4 — Social & Discovery Intelligence (Weeks 21–30) ⬜ Not started
**Goal:** Add social features and smarter recommendations.

| Week | Focus | Deliverables |
|------|-------|--------------|
| **W21–W23** | Follow System | Users can follow other users; public profiles. |
| **W24–W25** | Activity Feed | Feed of friends' ratings, reviews, and watchlist additions. |
| **W26–W27** | Recommendation Engine v1 | Simple collaborative/content-based recommendations from local ratings + TMDB genres. |
| **W28–W29** | Lists & Collections | Users can create custom lists (e.g., “Best Horror 2026”). |
| **W30** | Notifications | In-app notifications for follows and list collaborations. |

**Milestone:** A social movie-tracking platform comparable to a lightweight Letterboxd.

**Deadline:** End of Week 30 (approximately **7.5 months** from start).

---

### Phase 5 — Production Hardening & Scale (Weeks 31–40) ⏸️ Deferred (partially done out of order)
**Goal:** Make Kino deployable, observable, and scalable.

| Week | Focus | Deliverables |
|------|-------|--------------|
| **W31–W32** ⏸️ | DevOps & CI/CD | GitHub Actions pipeline for build, test, and Docker image publishing. **Worked on a separate `feature/kiii-deployment` branch; not merged — deferred.** |
| **W33–W34** ⬜ | Observability | Structured logging with correlation IDs; metrics with Micrometer + Prometheus; health dashboards. |
| **W35–W36** ⬜ | Caching & Resilience | Redis-backed distributed cache; Resilience4j retry/circuit breaker/rate limiter for TMDB. |
| **W37–W38** ⬜ | Security Hardening | HTTPS enforcement, input sanitization, CSRF protection, secrets management. |
| **W39–W40** ⬜ | Performance & SEO | Server-side rendering (Angular SSR) or prerendering for public pages; image optimization; lazy loading audit. |

**Milestone:** Production-ready deployment with monitoring, security, and performance guarantees.

**Deadline:** End of Week 40 (approximately **10 months** from start).

> The DevOps work (W31–W32) was started ahead of schedule but is **not on `main`**. See the [devops guide](devops/kiii-guide.md) and the [backlog](plans/backlog.md).

---

## 5. Technical Architecture Recommendations

### 5.1 Backend
- Keep the existing **controller → service → TmdbClient** layering.
- **PostgreSQL + Spring Data JPA + Flyway** are in place (Phase 3) for users, sessions, and future user-owned data. Entities live in `user.entity`; keep TMDB DTOs out of them.
- Add **MapStruct** or manual mappers to reduce mapping boilerplate as entities grow.
- Replace Caffeine with **Redis** once distributed caching is needed (auth is stateless, so sessions do not require it).
- Adopt **Resilience4j** for retry, circuit breaker, and rate limiting around `TmdbClient`.

### 5.2 Frontend
- Continue with **standalone components** and lazy-loaded routes.
- Introduce a lightweight **state management** solution (e.g., Angular Signals or NgRx) when user data grows.
- Create a shared **UI component library** (cards, carousels, skeletons, modals) to avoid duplication.
- Add **Angular SSR** or prerendering for SEO-critical public pages.

### 5.3 DevOps
- Use **Docker Compose** for local development with PostgreSQL and Redis.
- Add **GitHub Actions** for CI/CD.
- Deploy backend to **Railway, Render, Fly.io, or AWS ECS**; frontend to **Vercel/Netlify** or served via Nginx in the same Docker stack.

---

## 6. Risk Management

| Risk | Impact | Mitigation |
|------|--------|------------|
| TMDB API quota or breaking changes | High | Abstract TMDB client; add caching, retries, and graceful degradation. |
| Scope creep on social features | High | Strictly gate Phase 4 until Phase 3 is complete and stable. |
| Lack of tests slows refactoring | Medium | Make testing the first priority in Phase 1. |
| Authentication/security vulnerabilities | High | Use proven libraries (Spring Security, JWT); conduct a security review before public launch. |
| Part-time availability | Medium | Keep phases small and vertical; each phase should produce a shippable increment. |

---

## 7. Success Metrics

| Phase | Key Metrics |
|-------|-------------|
| Phase 1 | Backend test coverage ≥60%; zero hardcoded dev URLs; all endpoints validated. |
| Phase 2 | Trailer/season features shipped; Lighthouse score ≥80 on mobile. |
| Phase 3 | ✅ Accounts, watchlist, favorites, ratings, reviews and a private profile; all restore after sign-out. |
| Phase 3.5 | ✅ S1–S6 shipped: public discovery, watched/diary logging, rich detail pages, exact-target community histograms, batch-hydrated poster actions, Profile Overview, Like-backed pins, review snapshots, dense Watched grid and chronological Diary; S7 remains. |
| Phase 4 | Social graph functional; recommendation endpoint returning results. |
| Phase 5 | CI/CD green; <200ms p95 API latency; 99% uptime target. |

---

## 8. Immediate Next Steps

1. **Implement Phase 3.5 S7.** Add Person page watched-progress and role/media filters, then complete mobile navigation alignment and the final clean-database/E2E pass.
2. **Preserve the S4–S6 data semantics in S7.** Community watch counts must use exact-target diary entries rather than current `watched_items` markers; Diary includes `REVIEW` + `WATCH`, while public review feeds include `REVIEW` only. Episode activity must not roll into parent TV summaries, and current ratings must remain distinct from historical diary scores.
3. Add API documentation (OpenAPI/Swagger), including auth, watchlist, favorites, ratings, reviews, watched, personal-state, batch hydration, community-summary, profile/diary/pin and log endpoints.
4. Run a manual Lighthouse audit to confirm the Phase 2 mobile score target (≥80) and investigate the non-blocking initial-bundle warning. S6 already verified fresh V1–V7 and populated V6 → V7 upgrades on disposable PostgreSQL 18; S7 retains the final clean-Compose verification.

---

## 9. Notes

- Deadlines assume part-time effort. Adjust by compressing or extending phases based on actual capacity.
- The roadmap intentionally defers heavy social features until a solid auth/persistence foundation exists.
- Regular retrospectives at the end of each phase are recommended to re-prioritize based on user feedback.
- Dates in phase headings are planning hints from the original draft (July 2026); treat them as relative effort, not fixed calendar dates.

---

*End of roadmap.*
