import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router } from '@angular/router';
import { authInterceptor } from './auth.interceptor';
import { TokenStorage } from './token-storage';
import { UserDto } from '../models/auth.models';
import { environment } from '../../../environments/environment';

const user: UserDto = { id: 1, email: 'a@b.c', displayName: 'A', role: 'USER', createdAt: '2026-01-01T00:00:00Z' };

/** Builds a JWT-shaped token whose exp is `offsetSeconds` from now. */
function token(offsetSeconds: number): string {
  const payload = btoa(JSON.stringify({ sub: '1', exp: Math.floor(Date.now() / 1000) + offsetSeconds }));
  return `h.${payload}.s`;
}

describe('authInterceptor', () => {
  let http: HttpTestingController;
  let client: HttpClient;
  let navigating: unknown[];

  beforeEach(() => {
    localStorage.clear();
    navigating = [];
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        {
          provide: Router,
          useValue: {
            url: '/movies/popular',
            navigate: (commands: unknown[], extras: unknown) => {
              navigating.push([commands, extras]);
              return Promise.resolve(true);
            },
          },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    client = TestBed.inject(HttpClient);
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  it('attaches the bearer token to outgoing requests', () => {
    TokenStorage.save(token(3600), 'r', user);

    client.get(`${environment.apiUrl}/movies/popular`).subscribe();

    const request = http.expectOne(`${environment.apiUrl}/movies/popular`);
    expect(request.request.headers.get('Authorization')).toBe(`Bearer ${token(3600)}`);
    request.flush({});
  });

  it('refreshes once and replays the request after a 401', () => {
    TokenStorage.save(token(-60), 'refresh-1', user);

    client.get(`${environment.apiUrl}/movies/popular`).subscribe();

    const first = http.expectOne(`${environment.apiUrl}/movies/popular`);
    expect(first.request.headers.get('Authorization')).toBe(`Bearer ${token(-60)}`);
    first.flush(null, { status: 401, statusText: 'Unauthorized' });

    const refresh = http.expectOne(`${environment.apiUrl}/auth/refresh`);
    expect(refresh.request.body).toEqual({ refreshToken: 'refresh-1' });
    refresh.flush({
      accessToken: token(3600),
      refreshToken: 'refresh-2',
      expiresInSeconds: 900,
      refreshExpiresInSeconds: 1,
      user,
    });

    const replay = http.expectOne(`${environment.apiUrl}/movies/popular`);
    expect(replay.request.headers.get('Authorization')).toBe(`Bearer ${token(3600)}`);
    replay.flush({ ok: true });
    expect(TokenStorage.refreshToken).toBe('refresh-2');
  });

  it('shares a single refresh between concurrent 401s', () => {
    TokenStorage.save(token(-60), 'refresh-1', user);

    client.get(`${environment.apiUrl}/movies/popular`).subscribe();
    client.get(`${environment.apiUrl}/movies/trending`).subscribe();

    http.expectOne(`${environment.apiUrl}/movies/popular`).flush(null, { status: 401, statusText: 'Unauthorized' });
    http.expectOne(`${environment.apiUrl}/movies/trending`).flush(null, { status: 401, statusText: 'Unauthorized' });

    http.expectOne(`${environment.apiUrl}/auth/refresh`).flush({
      accessToken: token(3600),
      refreshToken: 'refresh-2',
      expiresInSeconds: 900,
      refreshExpiresInSeconds: 1,
      user,
    });

    http.expectOne(`${environment.apiUrl}/movies/popular`).flush({});
    http.expectOne(`${environment.apiUrl}/movies/trending`).flush({});
  });

  it('does not retry auth endpoints (no refresh loops)', () => {
    TokenStorage.save(token(-60), 'refresh-1', user);

    client.post(`${environment.apiUrl}/auth/login`, {}).subscribe({ error: () => undefined });

    http.expectOne(`${environment.apiUrl}/auth/login`).flush(null, { status: 401, statusText: 'Unauthorized' });

    http.expectNone(`${environment.apiUrl}/auth/refresh`);
    expect(navigating).toHaveLength(0);
  });

  it('clears the session and redirects to /login when the refresh fails', () => {
    TokenStorage.save(token(-60), 'refresh-1', user);

    client.get(`${environment.apiUrl}/movies/popular`).subscribe({ error: () => undefined });

    http.expectOne(`${environment.apiUrl}/movies/popular`).flush(null, { status: 401, statusText: 'Unauthorized' });
    http.expectOne(`${environment.apiUrl}/auth/refresh`).flush(null, { status: 401, statusText: 'Unauthorized' });

    expect(TokenStorage.accessToken).toBeNull();
    expect(TokenStorage.refreshToken).toBeNull();
    expect(navigating[0]).toEqual([['/login'], { queryParams: { returnUrl: '/movies/popular' } }]);
  });

  it('passes non-401 errors through untouched', () => {
    TokenStorage.save(token(3600), 'r', user);

    client.get(`${environment.apiUrl}/movies/popular`).subscribe({ error: () => undefined });

    http.expectOne(`${environment.apiUrl}/movies/popular`).flush(null, { status: 500, statusText: 'Server Error' });

    http.expectNone(`${environment.apiUrl}/auth/refresh`);
    expect(navigating).toHaveLength(0);
  });
});
