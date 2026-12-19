import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { firstValueFrom } from 'rxjs';
import { WatchedService } from './watched.service';
import { environment } from '../../../environments/environment';
import { AuthService } from '../auth/auth.service';

const target = { mediaType: 'EPISODE' as const, tmdbId: 1396, seasonNumber: 1, episodeNumber: 2 };

describe('WatchedService', () => {
  let service: WatchedService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(WatchedService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  async function authenticate(): Promise<void> {
    const auth = TestBed.inject(AuthService);
    const done = firstValueFrom(auth.login({ email: 'member@example.com', password: 'password123' }));
    const payload = btoa(JSON.stringify({ sub: '1', exp: Math.floor(Date.now() / 1000) + 3600 }));
    http.expectOne(`${environment.apiUrl}/auth/login`).flush({
      accessToken: `h.${payload}.s`,
      refreshToken: 'refresh',
      user: { id: 1, email: 'member@example.com', displayName: 'Member', role: 'USER', createdAt: '2026-01-01T00:00:00Z' },
    });
    await done;
  }

  it('marks an episode with its full target and refreshes the watchlist count', async () => {
    const done = firstValueFrom(service.mark(target));
    const request = http.expectOne(`${environment.apiUrl}/watched`);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toMatchObject({
      mediaType: 'EPISODE', tmdbId: 1396, seasonNumber: 1, episodeNumber: 2, removeFromWatchlist: true,
    });
    request.flush({
      target,
      snapshot: { title: 'Episode', subtitle: 'S1E2', posterUrl: null, releaseDate: null, rating: null },
      personal: { inWatchlist: false, favorite: false, rating: null, watched: true, logCount: 3 },
    });
    await done;
    expect(service.isWatched(target)).toBe(true);
    expect(service.logCount(target)).toBe(3);
    http.expectOne(`${environment.apiUrl}/watchlist/count`).flush({ count: 0 });
  });

  it('lists current markers with all canonical filter and paging params', async () => {
    const done = firstValueFrom(service.list({
      page: 2,
      mediaType: 'EPISODE',
      minRating: 7,
      decade: 2020,
      sortBy: 'title',
      sortOrder: 'asc',
    }));
    const request = http.expectOne(req => req.url === `${environment.apiUrl}/watched` && req.method === 'GET');
    expect(request.request.method).toBe('GET');
    expect(request.request.params.get('page')).toBe('2');
    expect(request.request.params.get('mediaType')).toBe('EPISODE');
    expect(request.request.params.get('minRating')).toBe('7');
    expect(request.request.params.get('decade')).toBe('2020');
    expect(request.request.params.get('sortBy')).toBe('title');
    expect(request.request.params.get('sortOrder')).toBe('asc');
    request.flush({
      page: 2, totalPages: 2, totalResults: 1,
      items: [{ id: 99, hasReview: true, personal: { rating: 9 }, rating: 6.2 }],
    });
    const response = await done;
    expect(response.items[0].hasReview).toBe(true);
    expect(response.items[0].personal?.rating).toBe(9);
    expect(response.items[0].rating).toBe(6.2);
  });

  it('unmarks with episode params while preserving diary history', async () => {
    service.seed(target, true, 3);
    const done = firstValueFrom(service.unmark(target));
    const request = http.expectOne(req => req.url === `${environment.apiUrl}/watched/EPISODE/1396`);
    expect(request.request.method).toBe('DELETE');
    expect(request.request.params.get('seasonNumber')).toBe('1');
    expect(request.request.params.get('episodeNumber')).toBe('2');
    request.flush(null);
    await done;
    expect(service.isWatched(target)).toBe(false);
    expect(service.logCount(target)).toBe(3);
  });

  it('does not make a private check request for guests and deduplicates invalid ids', async () => {
    const response = await firstValueFrom(service.check('MOVIE', [4, 4, 0, -2, 1.5]));
    expect(response).toEqual({ mediaType: 'MOVIE', watchedTmdbIds: [] });
    http.expectNone(`${environment.apiUrl}/watched/check`);
  });

  it('sends exactly 500 distinct ids in one request', async () => {
    await authenticate();
    const ids = Array.from({ length: 500 }, (_, index) => index + 1);
    const done = firstValueFrom(service.check('TV', ids));
    const request = http.expectOne(`${environment.apiUrl}/watched/check`);
    expect(request.request.body.tmdbIds).toHaveLength(500);
    request.flush({ mediaType: 'TV', watchedTmdbIds: [500] });
    expect((await done).watchedTmdbIds).toEqual([500]);
    http.expectNone(`${environment.apiUrl}/watched/check`);
  });

  it('chunks 501 distinct ids sequentially into 500 and 1 and combines results', async () => {
    await authenticate();
    const ids = Array.from({ length: 501 }, (_, index) => index + 1);
    const done = firstValueFrom(service.check({ mediaType: 'MOVIE', tmdbIds: [...ids, 1, 0] }));
    const first = http.expectOne(`${environment.apiUrl}/watched/check`);
    expect(first.request.method).toBe('POST');
    expect(first.request.body.mediaType).toBe('MOVIE');
    expect(first.request.body.tmdbIds).toHaveLength(500);
    expect(first.request.body.tmdbIds[0]).toBe(1);
    expect(first.request.body.tmdbIds[499]).toBe(500);
    expect(http.match(request => request.url === `${environment.apiUrl}/watched/check`)).toHaveLength(0);
    first.flush({ mediaType: 'MOVIE', watchedTmdbIds: [1, 500, 1] });

    const second = http.expectOne(`${environment.apiUrl}/watched/check`);
    expect(second.request.body.tmdbIds).toEqual([501]);
    second.flush({ mediaType: 'MOVIE', watchedTmdbIds: [501, 501] });
    expect((await done).watchedTmdbIds).toEqual([1, 500, 501]);
  });

  it('checks movie and TV parent targets while excluding episodes in checkMany', async () => {
    await authenticate();
    const done = firstValueFrom(service.checkMany([
      { mediaType: 'MOVIE', tmdbId: 10 },
      { mediaType: 'TV', tmdbId: 20 },
      { mediaType: 'EPISODE', tmdbId: 20, seasonNumber: 1, episodeNumber: 2 },
    ]));
    const requests = http.match(request => request.url === `${environment.apiUrl}/watched/check`);
    expect(requests).toHaveLength(2);
    const movie = requests.find(request => request.request.body.mediaType === 'MOVIE')!;
    const tv = requests.find(request => request.request.body.mediaType === 'TV')!;
    expect(movie.request.body.tmdbIds).toEqual([10]);
    expect(tv.request.body.tmdbIds).toEqual([20]);
    movie.flush({ mediaType: 'MOVIE', watchedTmdbIds: [10] });
    tv.flush({ mediaType: 'TV', watchedTmdbIds: [] });
    expect(await done).toEqual(new Set(['MOVIE:10']));
  });

  it('suppresses a late check after the session is cleared', async () => {
    await authenticate();
    let emitted = false;
    let completed = false;
    service.check('TV', [20]).subscribe({
      next: () => emitted = true,
      complete: () => completed = true,
    });
    const request = http.expectOne(`${environment.apiUrl}/watched/check`);
    TestBed.inject(AuthService).clearSession();
    request.flush({ mediaType: 'TV', watchedTmdbIds: [20] });
    expect(emitted).toBe(false);
    expect(completed).toBe(true);
  });

  it('invalidates checks on session start without discarding keyed S6 markers', async () => {
    await authenticate();
    service.seed({ mediaType: 'MOVIE', tmdbId: 10 }, true, 2);
    let emitted = false;
    service.check('MOVIE', [10]).subscribe({ next: () => emitted = true });
    const request = http.expectOne(`${environment.apiUrl}/watched/check`);
    TestBed.inject(AuthService).sessionStarted.next();
    request.flush({ mediaType: 'MOVIE', watchedTmdbIds: [10] });
    expect(emitted).toBe(false);
    expect(service.isWatched({ mediaType: 'MOVIE', tmdbId: 10 })).toBe(true);
    expect(service.logCount({ mediaType: 'MOVIE', tmdbId: 10 })).toBe(2);
  });

  it('suppresses an older same-media request when a newer check supersedes it', async () => {
    await authenticate();
    const results: number[][] = [];
    service.check('MOVIE', [1]).subscribe(response => results.push(response.watchedTmdbIds));
    const older = http.expectOne(`${environment.apiUrl}/watched/check`);
    const newerDone = firstValueFrom(service.check('MOVIE', [2]));
    const newer = http.expectOne(`${environment.apiUrl}/watched/check`);
    newer.flush({ mediaType: 'MOVIE', watchedTmdbIds: [2] });
    older.flush({ mediaType: 'MOVIE', watchedTmdbIds: [1] });
    expect((await newerDone).watchedTmdbIds).toEqual([2]);
    expect(results).toEqual([]);
  });
});
