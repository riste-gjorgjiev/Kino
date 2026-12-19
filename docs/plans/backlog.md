# Backlog

Known issues, deferred work and follow-ups. Not a commitment — just so nothing is forgotten.

## Deferred

- ⏸️ **DevOps / KIII deployment.** Dockerfile hardening, GitHub Actions CI/CD and the Kubernetes manifests currently live on a separate branch (`feature/kiii-deployment`) that is **not** merged into `main`. The plan is to clean it up and re-apply it deliberately later. Until then, [devops/kiii-guide.md](../devops/kiii-guide.md) and [devops/kiii-report.md](../devops/kiii-report.md) describe a target state that is not yet in the repository. Do not submit the report as-is without first landing the branch.
  - When re-applying, standardise on a single Kubernetes namespace (`kino-kiii`).
  - Verify the frontend build arg for the API URL before merging (the branch changed `environment.prod.ts` to `/api`; `main` now also does).
- ✅ **CI on `main`.** `.github/workflows/ci.yml` runs the backend tests, a Flyway check against PostgreSQL 18, the frontend tests and both builds, and the mocked-API Playwright suite on every push and PR.
- ✅ **Flyway verification in CI.** CI boots the app against a real `postgres:18-alpine` twice and inspects `flyway_schema_history` (currently V1–V7), including explicit V7 profile/review schema checks. S4 passed a populated V5 → V6 upgrade and S6 passed a populated V6 → V7 upgrade with exact-target backfill and pin-constraint assertions; automating those upgrade fixtures in CI remains future work.
- ⏸️ **Auth hardening (Phase 5 / W19–W20).** Email verification, password reset, login rate limiting/account lockout, refresh-token cleanup job (`RefreshTokenService.deleteExpired` already exists, no scheduler yet), admin role, profile editing. Refresh tokens live in `localStorage`; httpOnly-cookie storage is a Phase 5 security-hardening candidate.
- ✅ **Public read / private write.** Discovery, details, people, landing and public reviews are anonymous; writes and user-owned reads (including watched, logs and personal hydration) require JWT.

## Known limitations

- **H2 does not faithfully enforce owner uniqueness.** The `NULLS NOT DISTINCT` indexes on `watchlist_items`, `favorite_items`, `ratings`, and `watched_items` require real-PostgreSQL verification; H2 only reports them. S4's watched null-key uniqueness was verified on PostgreSQL 18.
- ✅ **Episode personal state is preloaded.** Season/episode responses now include watchlist, favorite, rating, watched, and logCount state using copied DTOs and batch queries outside the public cache.
- **Watchlist-page row removal is not optimistic.** The dedicated Watchlist page keeps an invalidated row on screen (button disabled) until DELETE completes. Shared detail/poster toggles now use optimistic updates with full rollback.
- ✅ **Batch personal state exposes row ids.** `POST /api/personal/batch` returns watchlist/favorite/rating ids with authoritative state, so detail, episode and poster removals no longer walk list pages.
- **Community aggregates are uncached.** This keeps histograms fresh, but rating/favorite target-leading indexes and query plans should be reviewed with real data before Phase 5 scale work; no S5 migration was added.
- **Review section shows one page.** The API pages at 20 entries per title; the UI renders the first page only. Add "load more" when titles routinely exceed that.
- **Watchlist snapshot has no genres.** The page can sort by rating/date/title but cannot filter by genre/year; genres would need a column (or a TMDB hop) on save.
- **Saving people** is not supported (no `PERSON` item type); decide whether "saved people" is a list or part of profiles before adding it.
- **Auth tokens in localStorage.** Readable by any script on the page (XSS). Bounded by 15-minute access tokens and refresh rotation with replay detection.
- **Legacy filtering scope.** Older `MediaFilterService` list endpoints still filter only the current TMDB page. The S3 Browse Hub uses server-side TMDB Discover/trending filters instead; do not reintroduce the old disclaimer on Browse.
- **Log POST retries.** `POST /api/logs` is intentionally non-idempotent because each successful diary request appends an entry. The UI blocks double-submit and never auto-retries; a client idempotency key is a future hardening option.
- ✅ **Watched-list personal metadata.** `GET /api/watched` now uses one personal batch call per page and adds an exact-target, REVIEW-only `hasReview` flag. Legacy remote snapshot reconciliation is tightly capped; unavailable metadata retains an intentional UI fallback.
- **Legacy review metadata is best-effort.** V7 stores snapshots on every new review/diary write and backfills existing rows from exact-target local data. Rows with no locally recoverable title may use bounded cached reconciliation; if the title is genuinely unavailable, the UI shows an Unknown title/poster placeholder rather than failing the feed.
- **Full Person filmographies can be large.** S7 intentionally removed the 50-credit cap so progress denominators are complete. Angular limits the DOM to 50 cards per Show more step and watched checks use sequential 500-ID chunks, but unusually prolific people can still produce large JSON responses; consider server-side filmography pagination in Phase 5 if real data shows a problem.
- **Initial bundle remains above the warning threshold.** Production is about 502 kB against the 500 kB warning budget, below the configured 1 MB error budget. Further route-level code splitting is Phase 5 work; do not hide this by raising the budget without analysis.

## Tooling / repo

- None open. `LICENSE` is MIT (confirmed) and [CHANGELOG.md](../../CHANGELOG.md) now tracks notable changes.

## Docs

- [ROADMAP.md](../ROADMAP.md) and the [Phase 3.5 execution plan](phase-3.5-ux-overhaul.md) are current through S7. Phase 3.5 is complete; Phase 4 (Follow System and public profiles) is next.
