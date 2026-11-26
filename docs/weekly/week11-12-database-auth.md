# Phase 3, Weeks 11–12: Database & Auth Infrastructure

## Goal

Give Kino a persistent store and a real identity: PostgreSQL + Flyway + Spring Data JPA, JWT-based
authentication (register / login / refresh / logout / me), a protected API surface, and a small
frontend auth foundation. Watchlist, favorites, ratings and reviews build on this in W13–W20 and are
**not** part of this increment.

## Decisions

| Decision | Rationale |
|----------|-----------|
| **PostgreSQL 18** in Docker Compose with a named volume (`kino-pgdata`) and a `pg_isready` healthcheck | First database, so no legacy migration. The backend waits for `db` to be healthy before booting. |
| **Flyway** for the schema (`V1__create_users.sql`, `V2__create_refresh_tokens.sql`), `spring.jpa.hibernate.ddl-auto=validate` | Entities and schema evolve separately from W13 on; `validate` turns drift into a startup failure instead of a runtime surprise. Boot 4 needs `spring-boot-starter-flyway` (the auto-configuration moved out of the core module). |
| **JWT access token (15 min) + rotating opaque refresh token (30 days)** | Stateless checks on every request, but with a real logout and revocable sessions. |
| **Refresh tokens stored as SHA-256 hashes, grouped in a family per login** | The raw token is shown to the client once. Presenting a *revoked* token is treated as theft and revokes the whole family. |
| **`RefreshTokenService` methods run in `REQUIRES_NEW` transactions and return a `Result` instead of throwing** | A replay must commit its family revocation; if the HTTP layer threw, the surrounding transaction would roll back and leave the replayed token usable. |
| **jjwt 0.13.0 (HS256)** | Small, current, and already resolvable locally. The secret is validated at startup (≥ 32 chars) via `@ConfigurationProperties` + `@Validated`. |
| **Roles:** every account is `USER`; registration cannot choose a role | No privilege escalation through the registration payload. Admin tooling is deferred. |
| **Auth errors reuse `ApiErrorDto`** | One error contract: a JSON 401 from `JsonSecurityErrorHandler` looks exactly like a validation 400. |
| **`SecurityConfig` is a plain `@Configuration`** (not `@AutoConfiguration`) | Boot 4's `@WebMvcTest` slice already loads Spring Security auto-configuration *and* user `@Configuration` classes, so a self-registering auto-configuration would double up. Plain `@Configuration` means slice tests see the production chain and opt out explicitly with `TestSecurityConfig`. |
| **Frontend:** signals + functional `HttpInterceptorFn`, localStorage, shared single-flight refresh | Matches the existing signal-based components; no new dependencies. Refreshing twice with the same token would look like token replay, so concurrent 401s share one refresh. |

## Backend changes

### Schema

```
users(id, email unique, password_hash, display_name, role, created_at, updated_at)
refresh_tokens(id, user_id → users, token_hash unique, family_id, expires_at, revoked_at, created_at)
```

### New/changed packages

```
mk.ukim.finki.wp.kino
├── user/
│   ├── entity/User, RefreshToken, Role
│   ├── repository/UserRepository, RefreshTokenRepository
│   └── security/KinoUserPrincipal, KinoUserDetailsService
├── auth/
│   ├── controller/AuthController
│   ├── service/AuthService, JwtService, RefreshTokenService
│   ├── security/JwtAuthenticationFilter, JsonSecurityErrorHandler, InvalidRefreshTokenException
│   └── dto/RegisterRequest, LoginRequest, RefreshRequest, AuthResponse, UserDto
├── config/SecurityConfig (rewritten), JwtProperties, AuthConfig, CorsConfig (→ CorsConfigurationSource bean)
└── exception/NotFoundException, ConflictException, GlobalExceptionHandler (new handlers, no 500-leak)
```

`CorsConfig` now publishes a single `CorsConfigurationSource` used by both Spring Security and MVC.
`GlobalExceptionHandler` also maps `RestClientException` (e.g. network failure) to 502 instead of a 500
with the exception message, hides internal messages on 500, and logs unhandled errors.

### API surface added

| Method | Path | Auth | Success |
|--------|------|------|---------|
| POST | `/api/auth/register` | public | 201 `AuthResponse` |
| POST | `/api/auth/login` | public | 200 `AuthResponse` |
| POST | `/api/auth/refresh` | public (refresh token in body) | 200 `AuthResponse` |
| POST | `/api/auth/logout` | bearer | 204 |
| GET | `/api/auth/me` | bearer | 200 `UserDto` |

`AuthResponse` = `{accessToken, refreshToken, expiresInSeconds, refreshExpiresInSeconds, user}`.
Validation follows the existing pattern (`fieldErrors` in the error body): email ≤320 and `@Email`,
password 8–72, display name 2–50. Emails are trimmed and lower-cased. Duplicate email → **409**;
bad credentials → **401** with the generic `Invalid email or password` (timing equalised with a dummy
bcrypt check for unknown emails).

### Access rules

- public: the three `/api/auth/*` endpoints above, `OPTIONS /**`, `/actuator/health/**`;
- `/api/**` requires a valid access token — **including the read-only media endpoints**;
- everything else is denied.

**Breaking change for API consumers:** the media endpoints are no longer anonymous. The deployed
frontend and any scripts calling the API directly need a token (or the rule needs relaxing — see
"Open decisions").

## Frontend changes

```
src/app/core/auth/         auth.service.ts, auth.interceptor.ts, auth.guard.ts, token-storage.ts
src/app/core/models/       auth.models.ts, api-error.model.ts
src/app/core/forms/        describe-error.ts
src/app/pages/auth/login   login.{ts,html,css}, login.spec.ts
src/app/pages/auth/register register.{ts,html,css}, register.spec.ts
src/app/pages/profile/     placeholder profile page (guarded)
```

- `app.config.ts` registers `withInterceptors([authInterceptor])`.
- Routes `/login`, `/register` (guest-only) and `/profile` (guarded, lazy) added.
- Desktop nav: **Sign in / Sign up** or an account menu (avatar initial, display name, Profile, Sign out).
- Mobile bottom bar: **Profile** tab when signed in, **Sign in** tab otherwise.
- The interceptor adds `Authorization: Bearer …`, refreshes once on a 401 (shared across concurrent
  requests), replays the original request, and on refresh failure clears the session and redirects to
  `/login?returnUrl=…`. Auth endpoints are never retried.

## Configuration

New environment variables (see `.env.example`):

| Variable | Default | Notes |
|----------|---------|-------|
| `KINO_DB_URL` | `jdbc:postgresql://localhost:5432/kino` | Compose overrides it to `…@db:5432` |
| `KINO_DB_USER` / `KINO_DB_PASSWORD` / `KINO_DB_NAME` | `kino` / `kino` / `kino` | Password defaults to `kino` for local use only |
| `KINO_JWT_SECRET` | — (required) | ≥ 32 characters; generate with `openssl rand -base64 48` |

The app refuses to start without a valid secret. Values in `.env` are read as a Java properties file —
do not wrap them in quotes.

## Testing

| Suite | Result |
|-------|--------|
| `cd kino-backend && ./mvnw test` | **194 tests**, hermetic (H2 in PostgreSQL mode, `ddl-auto=create-drop`, Flyway off) |
| `cd kino-frontend && npm test -- --watch=false` | **83 tests** |
| `cd kino-frontend && npm run test:e2e` | 2 tests (smoke + sign-in/guarded/sign-out flow, mocked API) |
| `npm run build` | clean; auth pages are lazy chunks, initial bundle ≈312 kB |
| Real PostgreSQL 18.6 run (local server) | Flyway applied V1+V2, `validate` passed, full auth flow verified with curl (201/400/401/409/204/200, replay revokes the family) |

Notable backend tests: `JwtServiceTest` (sign/verify, tampered, wrong secret, expired),
`RefreshTokenServiceTest` (hashing, rotation, family revocation on replay, expiry),
`AuthServiceTest` (normalisation, hashing, generic login errors, conflict),
`AuthFlowIntegrationTest` (real chain + filter, 11 end-to-end cases).

## Notes / follow-ups

- **Test datasource:** hermetic tests use H2 for the JPA slices and full-context tests; the Flyway
  migrations themselves are verified against real PostgreSQL (local server in this pass). A
  Testcontainers profile (`-Pit`) would make that reproducible in CI and is the recommended next step
  once CI on `main` exists (still deferred).
- **Request-body validation:** records bind correctly through Spring's parameter-name discovery
  (`-parameters` is on via the Boot parent). Keep constructor parameter names intact.
- Email verification, password reset, login rate limiting, refresh-token cleanup job, admin role,
  profile editing and httpOnly-cookie refresh tokens are deferred (Phase 5 hardening / W19–W20 / backlog).

---

*End of W11–W12 summary.*
