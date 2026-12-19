import { HttpErrorResponse, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, catchError, finalize, map, of, shareReplay, switchMap, throwError } from 'rxjs';
import { AuthService, isExpired } from './auth.service';
import { TokenStorage } from './token-storage';

const AUTH_PATHS = ['/auth/login', '/auth/register', '/auth/refresh'];

/** Shared in-flight refresh so parallel 401s trigger only one rotation. */
let inFlightRefresh: Observable<unknown> | null = null;

/**
 * Attaches bearer tokens and restores expired member sessions with one shared refresh.
 * Anonymous requests never refresh or redirect. Public reads continue anonymously if
 * a stale member session cannot be restored; protected actions return to Sign In.
 */
export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const token = TokenStorage.accessToken;

  if (token && isExpired(token) && !isAuthPath(request.url)) {
    if (!TokenStorage.refreshToken) {
      auth.clearSession();
      if (isPublicRead(request)) {
        return next(withoutBearer(request));
      }
      redirectToLogin(router);
      return throwError(() => new HttpErrorResponse({ status: 401, url: request.url }));
    }

    return refreshForRequest(auth, router, request).pipe(
      switchMap(refreshed => next(refreshed ? withFreshToken(request) : withoutBearer(request))),
    );
  }

  const authorised = token ? withBearer(request, token) : request;
  return next(authorised).pipe(
    catchError(error => {
      if (!isRetryable(error) || isAuthPath(request.url)) {
        return throwError(() => error);
      }

      if (!TokenStorage.refreshToken) {
        // A public endpoint should already accept this request anonymously. If a
        // stale token nevertheless caused a 401, clear it and retry without auth.
        if (isPublicRead(request) && TokenStorage.accessToken) {
          auth.clearSession();
          return next(withoutBearer(request));
        }
        return throwError(() => error);
      }

      return refreshForRequest(auth, router, request).pipe(
        switchMap(refreshed => next(refreshed ? withFreshToken(request) : withoutBearer(request))),
      );
    }),
  );
};

function refreshForRequest(
  auth: AuthService,
  router: Router,
  request: HttpRequest<unknown>,
): Observable<boolean> {
  return refreshOnce(auth).pipe(
    map(() => true),
    catchError(error => {
      auth.clearSession();
      if (isPublicRead(request)) {
        return of(false);
      }
      redirectToLogin(router);
      return throwError(() => error);
    }),
  );
}

function refreshOnce(auth: AuthService): Observable<unknown> {
  if (!TokenStorage.refreshToken) {
    return throwError(() => new Error('No refresh token'));
  }
  if (!inFlightRefresh) {
    inFlightRefresh = auth.refresh().pipe(
      finalize(() => {
        inFlightRefresh = null;
      }),
      shareReplay({ bufferSize: 1, refCount: true }),
    );
  }
  return inFlightRefresh;
}

function withFreshToken(request: HttpRequest<unknown>): HttpRequest<unknown> {
  const fresh = TokenStorage.accessToken;
  return fresh ? withBearer(request, fresh) : withoutBearer(request);
}

function withBearer(request: HttpRequest<unknown>, token: string): HttpRequest<unknown> {
  return request.clone({ setHeaders: { Authorization: `Bearer ${token}` } });
}

function withoutBearer(request: HttpRequest<unknown>): HttpRequest<unknown> {
  return request.clone({ headers: request.headers.delete('Authorization') });
}

function isRetryable(error: unknown): error is HttpErrorResponse {
  return error instanceof HttpErrorResponse && error.status === 401;
}

function isAuthPath(url: string): boolean {
  return AUTH_PATHS.some(path => url.includes(path));
}

function isPublicRead(request: HttpRequest<unknown>): boolean {
  if (request.method !== 'GET') return false;
  const pathname = new URL(request.url, 'http://kino.local').pathname;
  return pathname === '/api/reviews'
    || pathname === '/api/reviews/recent'
    || pathname === '/api/home/landing'
    || /^\/api\/ratings\/[^/]+\/\d+\/summary$/.test(pathname)
    || /^\/api\/(movies|tv|search|person)(\/|$)/.test(pathname);
}

function redirectToLogin(router: Router): void {
  const returnUrl = router.url;
  if (returnUrl.startsWith('/login') || returnUrl.startsWith('/register')) return;
  void router.navigate(['/login'], {
    queryParams: returnUrl ? { returnUrl } : {},
  });
}
