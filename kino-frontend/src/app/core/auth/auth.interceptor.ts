import { HttpErrorResponse, HttpEvent, HttpHandlerFn, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, catchError, finalize, shareReplay, switchMap, throwError } from 'rxjs';
import { AuthService } from './auth.service';
import { TokenStorage } from './token-storage';

const AUTH_PATHS = ['/auth/login', '/auth/register', '/auth/refresh'];

/**
 * Shared in-flight refresh so parallel 401s trigger a single rotation.
 * (Refreshing more than once with the same token would be treated as reuse
 * and revoke the whole session.)
 */
let inFlightRefresh: Observable<unknown> | null = null;

/**
 * Attaches the bearer token and recovers from a single 401 by refreshing once
 * and replaying the request.
 *
 * <ul>
 *   <li>Login/register/refresh requests are never retried (no loops).</li>
 *   <li>If the refresh fails the session is cleared and the user is sent to
 *       {@code /login?returnUrl=...}.</li>
 * </ul>
 */
export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);

  const token = TokenStorage.accessToken;
  const authorised = token ? withBearer(request, token) : request;

  return next(authorised).pipe(
    catchError(error => {
      if (!isRetryable(error) || isAuthPath(request.url)) {
        return throwError(() => error);
      }
      return refreshOnce(auth).pipe(
        switchMap(() => {
          const fresh = TokenStorage.accessToken;
          return next(fresh ? withBearer(request, fresh) : request);
        }),
        catchError(refreshError => {
          auth.clearSession();
          const returnUrl = router.url;
          void router.navigate(['/login'], {
            queryParams: returnUrl && returnUrl !== '/login' ? { returnUrl } : {},
          });
          return throwError(() => refreshError);
        }),
      );
    }),
  );
};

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

function withBearer(request: HttpRequest<unknown>, token: string): HttpRequest<unknown> {
  return request.clone({ setHeaders: { Authorization: `Bearer ${token}` } });
}

function isRetryable(error: unknown): error is HttpErrorResponse {
  return error instanceof HttpErrorResponse && error.status === 401;
}

function isAuthPath(url: string): boolean {
  return AUTH_PATHS.some(path => url.includes(path));
}
