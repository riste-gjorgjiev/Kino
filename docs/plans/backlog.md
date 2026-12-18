# Backlog

Known issues, deferred work and follow-ups. Not a commitment — just so nothing is forgotten.

## Deferred

- ⏸️ **DevOps / KIII deployment.** Dockerfile hardening, GitHub Actions CI/CD and the Kubernetes manifests currently live on a separate branch (`feature/kiii-deployment`) that is **not** merged into `main`. The plan is to clean it up and re-apply it deliberately later. Until then, [devops/kiii-guide.md](../devops/kiii-guide.md) and [devops/kiii-report.md](../devops/kiii-report.md) describe a target state that is not yet in the repository. Do not submit the report as-is without first landing the branch.
  - When re-applying, standardise on a single Kubernetes namespace (`kino-kiii`).
  - Verify the frontend build arg for the API URL before merging (the branch changed `environment.prod.ts` to `/api`; `main` now also does).
- ⏸️ **CI on `main`.** The GitHub Actions workflow exists only on the deferred branch. Add a build/test workflow to `main` when the DevOps branch is re-applied.

- ⏸️ **Flyway verification in CI.** `./mvnw test` runs on H2 (no Flyway), and the migrations are verified against a real PostgreSQL manually. Add a `-Pit` Testcontainers profile (Postgres image, `@Tag("integration")`) once CI on `main` exists.
- ⏸️ **Auth hardening (Phase 5 / W19–W20).** Email verification, password reset, login rate limiting/account lockout, refresh-token cleanup job (`RefreshTokenService.deleteExpired` already exists, no scheduler yet), admin role, profile editing. Refresh tokens live in `localStorage`; httpOnly-cookie storage is a Phase 5 security-hardening candidate.
- ⚠️ **Media API is authenticated.** W11–W12 protect every `/api/**` endpoint (only `/api/auth/register|login|refresh` and health are public). If anonymous browsing is wanted again, relax `SecurityConfig` to `permitAll` for the GET media endpoints; the frontend already tolerates it.

## Known limitations

- **H2 does not enforce the watchlist uniqueness.** The unique index on `watchlist_items` uses PostgreSQL's `NULLS NOT DISTINCT`; H2 only reports it. Verify with the query in [week13-watchlist.md](../weekly/week13-watchlist.md) when touching that table, or land the Testcontainers profile.
- **Watchlist state for episodes is not preloaded.** `GET /api/tv/{id}/seasons/{n}` does not include personal state, so episode toggles start unsaved until the watchlist page (or a save in the session) seeds them. (W14 seeds ids for every listed page, so removal works after a reload once the watchlist has been opened.)
- **Watchlist removal is not optimistic.** An invalidated item stays on screen (button disabled) until the DELETE completes, so a slow request feels unresponsive. Consider optimistic removal with rollback once the list grows.
- **Personal state does not expose row ids.** Un-favoriting or clearing a rating on a freshly loaded details page makes one extra list request to learn the id (in-session changes already know it). Expose ids on `personal` if this becomes noticeable.
- **Review section shows one page.** The API pages at 20 entries per title; the UI renders the first page only. Add "load more" when titles routinely exceed that.
- **No reviews on episodes in the UI.** Backend supports episode reviews; the episode rows do not offer them yet.
- **No ratings page yet.** Scores show on details and episode rows; listing/editing them all belongs to the W19–W20 profile.
- **Watchlist snapshot has no genres.** The page can sort by rating/date/title but cannot filter by genre/year; genres would need a column (or a TMDB hop) on save.
- **Saving people** is not supported (no `PERSON` item type); decide whether "saved people" is a list or part of profiles before adding it.
- **Auth tokens in localStorage.** Readable by any script on the page (XSS). Bounded by 15-minute access tokens and refresh rotation with replay detection.
- **Filtering scope.** `MediaFilterService` filters and sorts only the current TMDB page (20 items); it does not fetch additional pages to fill a filtered result set. `totalPages`/`totalResults` are passed through from TMDB, so paging metadata stays correct. The UI states this explicitly: "Filters and sorting apply to the current page of results." Fetching multiple pages per request remains a possible future improvement.
- **Person search.** Multi-search (`/api/search/all`) filters out people. People are discoverable through cast clicks on details pages. Adding a person search tab is a possible future improvement.

## Tooling / repo

- None open. `LICENSE` is MIT (confirmed) and [CHANGELOG.md](../../CHANGELOG.md) now tracks notable changes.

## Docs

- None open. [ROADMAP.md](../ROADMAP.md) status markers are current; Phase 2 (W5–W10) is documented in the weekly notes, including [week9-person-details.md](../weekly/week9-person-details.md) and [week10-responsive-animation.md](../weekly/week10-responsive-animation.md).
