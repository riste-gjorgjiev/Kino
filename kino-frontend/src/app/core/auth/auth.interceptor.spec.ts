import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router } from '@angular/router';
import { authInterceptor } from './auth.interceptor';
import { TokenStorage } from './token-storage';
import { UserDto } from '../models/auth.models';
import { environment } from '../../../environments/environment';

const user: UserDto = { id: 1, email: 'a@b.c', displayName: 'A', role: 'USER', createdAt: '2026-01-01T00:00:00Z' };

function token(offsetSeconds: number): string {
  const payload = btoa(JSON.stringify({ sub: '1', exp: Math.floor(Date.now() / 1000) + offsetSeconds }));
  return `h.${payload}.s`;
}

function authResponse(accessToken = token(3600), refreshToken = 'refresh-2') {
  return {
    accessToken,
    refreshToken,
    expiresInSeconds: 900,
    refreshExpiresInSeconds: 1,
    user,
  };
}

describe('authInterceptor', () => {
  let http: HttpTestingController;
  let client: HttpClient;
  let navigating: unknown[];
  let routerUrl: string;

  beforeEach(() => {
    localStorage.clear();
    navigating = [];
    routerUrl = '/movies/details/1';
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        {
          provide: Router,
          useValue: {
            get url() { return routerUrl; },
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

  it('attaches a valid bearer token to outgoing requests', () => {
    TokenStorage.save(token(3600), 'r', user);

    client.get(`${environment.apiUrl}/movies/popular`).subscribe();

    const request = http.expectOne(`${environment.apiUrl}/movies/popular`);
    expect(request.request.headers.get('Authorization')).toBe(`Bearer ${token(3600)}`);
    request.flush({});
  });

  it('does not refresh or redirect an anonymous request after a 401', () => {
    let status = 0;
    client.get(`${environment.apiUrl}/movies/popular`).subscribe({ error: error => status = error.status });

    http.expectOne(`${environment.apiUrl}/movies/popular`).flush(null, { status: 401, statusText: 'Unauthorized' });

    expect(status).toBe(401);
    http.expectNone(`${environment.apiUrl}/auth/refresh`);
    expect(navigating).toHaveLength(0);
  });

  it('refreshes once and replays a request after a 401', () => {
    TokenStorage.save(token(3600), 'refresh-1', user);

    client.get(`${environment.apiUrl}/movies/popular`).subscribe();

    const first = http.expectOne(`${environment.apiUrl}/movies/popular`);
    first.flush(null, { status: 401, statusText: 'Unauthorized' });

    const refresh = http.expectOne(`${environment.apiUrl}/auth/refresh`);
    expect(refresh.request.body).toEqual({ refreshToken: 'refresh-1' });
    const fresh = token(3600);
    refresh.flush(authResponse(fresh));

    const replay = http.expectOne(`${environment.apiUrl}/movies/popular`);
    expect(replay.request.headers.get('Authorization')).toBe(`Bearer ${fresh}`);
    replay.flush({ ok: true });
  });

  it('shares a single refresh between concurrent 401s', () => {
    TokenStorage.save(token(3600), 'refresh-1', user);

    client.get(`${environment.apiUrl}/movies/popular`).subscribe();
    client.get(`${environment.apiUrl}/movies/trending`).subscribe();

    http.expectOne(`${environment.apiUrl}/movies/popular`).flush(null, { status: 401, statusText: 'Unauthorized' });
    http.expectOne(`${environment.apiUrl}/movies/trending`).flush(null, { status: 401, statusText: 'Unauthorized' });

    const fresh = token(3600);
    http.expectOne(`${environment.apiUrl}/auth/refresh`).flush(authResponse(fresh));

    const popular = http.expectOne(`${environment.apiUrl}/movies/popular`);
    const trending = http.expectOne(`${environment.apiUrl}/movies/trending`);
    expect(popular.request.headers.get('Authorization')).toBe(`Bearer ${fresh}`);
    expect(trending.request.headers.get('Authorization')).toBe(`Bearer ${fresh}`);
    popular.flush({});
    trending.flush({});
  });

  it('refreshes an expired member token before a public detail request', () => {
    TokenStorage.save(token(-60), 'refresh-1', user);
    const fresh = token(3600);

    client.get(`${environment.apiUrl}/movies/1`).subscribe();

    http.expectOne(`${environment.apiUrl}/auth/refresh`).flush(authResponse(fresh));
    const request = http.expectOne(`${environment.apiUrl}/movies/1`);
    expect(request.request.headers.get('Authorization')).toBe(`Bearer ${fresh}`);
    request.flush({ personal: null });
    expect(navigating).toHaveLength(0);
  });

  it('continues a public read anonymously when proactive refresh fails', () => {
    TokenStorage.save(token(-60), 'refresh-1', user);

    client.get(`${environment.apiUrl}/movies/1`).subscribe();

    http.expectOne(`${environment.apiUrl}/auth/refresh`).flush(null, { status: 401, statusText: 'Unauthorized' });
    const retry = http.expectOne(`${environment.apiUrl}/movies/1`);
    expect(retry.request.headers.has('Authorization')).toBe(false);
    retry.flush({ personal: null });

    expect(TokenStorage.accessToken).toBeNull();
    expect(navigating).toHaveLength(0);
  });

  it('continues a public read anonymously when refresh after a 401 fails', () => {
    TokenStorage.save(token(3600), 'refresh-1', user);

    client.get(`${environment.apiUrl}/movies/1`).subscribe();
    http.expectOne(`${environment.apiUrl}/movies/1`).flush(null, { status: 401, statusText: 'Unauthorized' });
    http.expectOne(`${environment.apiUrl}/auth/refresh`).flush(null, { status: 401, statusText: 'Unauthorized' });

    const retry = http.expectOne(`${environment.apiUrl}/movies/1`);
    expect(retry.request.headers.has('Authorization')).toBe(false);
    retry.flush({ personal: null });
    expect(TokenStorage.accessToken).toBeNull();
    expect(navigating).toHaveLength(0);
  });

  it('sends an expired token without a refresh token anonymously on public reads', () => {
    TokenStorage.save(token(-60), '', user);

    client.get(`${environment.apiUrl}/movies/1`).subscribe();

    const request = http.expectOne(`${environment.apiUrl}/movies/1`);
    expect(request.request.headers.has('Authorization')).toBe(false);
    request.flush({ personal: null });
    expect(TokenStorage.accessToken).toBeNull();
    expect(navigating).toHaveLength(0);
  });

  it('does not retry auth endpoints', () => {
    TokenStorage.save(token(3600), 'refresh-1', user);

    client.post(`${environment.apiUrl}/auth/login`, {}).subscribe({ error: () => undefined });
    http.expectOne(`${environment.apiUrl}/auth/login`).flush(null, { status: 401, statusText: 'Unauthorized' });

    http.expectNone(`${environment.apiUrl}/auth/refresh`);
    expect(navigating).toHaveLength(0);
  });

  it('clears the session and redirects protected actions when refresh fails', () => {
    TokenStorage.save(token(3600), 'refresh-1', user);

    client.put(`${environment.apiUrl}/watchlist`, {}).subscribe({ error: () => undefined });
    http.expectOne(`${environment.apiUrl}/watchlist`).flush(null, { status: 401, statusText: 'Unauthorized' });
    http.expectOne(`${environment.apiUrl}/auth/refresh`).flush(null, { status: 401, statusText: 'Unauthorized' });

    expect(TokenStorage.accessToken).toBeNull();
    expect(TokenStorage.refreshToken).toBeNull();
    expect(navigating[0]).toEqual([['/login'], { queryParams: { returnUrl: routerUrl } }]);
  });

  it('redirects an expired protected action without a refresh token', () => {
    TokenStorage.save(token(-60), '', user);
    let status = 0;

    client.put(`${environment.apiUrl}/watchlist`, {}).subscribe({ error: error => status = error.status });

    expect(status).toBe(401);
    http.expectNone(`${environment.apiUrl}/watchlist`);
    expect(navigating[0]).toEqual([['/login'], { queryParams: { returnUrl: routerUrl } }]);
  });

  it('keeps the public landing readable when a stale session cannot be restored', () => {
    TokenStorage.save(token(-60), '', user);

    client.get(`${environment.apiUrl}/home/landing`).subscribe();

    const request = http.expectOne(`${environment.apiUrl}/home/landing`);
    expect(request.request.headers.has('Authorization')).toBe(false);
    request.flush({ hero: null, popular: [] });
    expect(navigating).toHaveLength(0);
  });

  it('keeps home activity private when a stale session cannot be restored', () => {
    TokenStorage.save(token(-60), '', user);
    let status = 0;

    client.get(`${environment.apiUrl}/home/activity`).subscribe({ error: error => status = error.status });

    expect(status).toBe(401);
    http.expectNone(`${environment.apiUrl}/home/activity`);
    expect(navigating[0]).toEqual([['/login'], { queryParams: { returnUrl: routerUrl } }]);
  });

  it('keeps recent reviews public for an expired session without a refresh token', () => {
    TokenStorage.save(token(-60), '', user);
    let body: unknown;

    client.get(`${environment.apiUrl}/reviews/recent`).subscribe(response => body = response);

    const request = http.expectOne(`${environment.apiUrl}/reviews/recent`);
    expect(request.request.headers.has('Authorization')).toBe(false);
    request.flush([]);
    expect(body).toEqual([]);
    expect(TokenStorage.accessToken).toBeNull();
    expect(navigating).toHaveLength(0);
  });

  it('retries recent reviews anonymously after a stale-token 401 without redirecting', () => {
    TokenStorage.save(token(3600), '', user);

    client.get(`${environment.apiUrl}/reviews/recent`).subscribe();
    http.expectOne(`${environment.apiUrl}/reviews/recent`)
      .flush(null, { status: 401, statusText: 'Unauthorized' });

    const retry = http.expectOne(`${environment.apiUrl}/reviews/recent`);
    expect(retry.request.headers.has('Authorization')).toBe(false);
    retry.flush([]);
    expect(navigating).toHaveLength(0);
  });

  for (const path of ['mine', 'count']) {
    it(`keeps reviews/${path} protected when an expired session has no refresh token`, () => {
      TokenStorage.save(token(-60), '', user);
      let status = 0;

      client.get(`${environment.apiUrl}/reviews/${path}`).subscribe({ error: error => status = error.status });

      expect(status).toBe(401);
      http.expectNone(`${environment.apiUrl}/reviews/${path}`);
      expect(navigating[0]).toEqual([['/login'], { queryParams: { returnUrl: routerUrl } }]);
    });
  }

  it('keeps the public ratings summary anonymous for an expired session without refresh', () => {
    TokenStorage.save(token(-60), '', user);
    const url = `${environment.apiUrl}/ratings/MOVIE/550/summary`;

    client.get(url).subscribe();

    const request = http.expectOne(url);
    expect(request.request.headers.has('Authorization')).toBe(false);
    request.flush({ averageStars: null, totalRatings: 0, totalWatches: 0, totalLikes: 0, distribution: {} });
    expect(navigating).toHaveLength(0);
  });

  it('keeps batch personal hydration protected for an expired session without refresh', () => {
    TokenStorage.save(token(-60), '', user);
    const url = `${environment.apiUrl}/personal/batch`;
    let status = 0;

    client.post(url, { targets: [] }).subscribe({ error: error => status = error.status });

    expect(status).toBe(401);
    http.expectNone(url);
    expect(navigating[0]).toEqual([['/login'], { queryParams: { returnUrl: routerUrl } }]);
  });

  it('passes non-401 errors through untouched', () => {
    TokenStorage.save(token(3600), 'refresh-1', user);
    let status = 0;

    client.get(`${environment.apiUrl}/movies/popular`).subscribe({ error: error => status = error.status });
    http.expectOne(`${environment.apiUrl}/movies/popular`).flush(null, { status: 500, statusText: 'Server Error' });

    expect(status).toBe(500);
    http.expectNone(`${environment.apiUrl}/auth/refresh`);
    expect(navigating).toHaveLength(0);
  });
});
