import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { firstValueFrom } from 'rxjs';
import { PersonalService } from './personal.service';
import { PersonalTarget } from '../models/personal.models';
import { TokenStorage } from '../auth/token-storage';
import { environment } from '../../../environments/environment';

const movie: PersonalTarget = { mediaType: 'MOVIE', tmdbId: 550 };

function signIn(): void {
  const payload = btoa(JSON.stringify({ sub: '7', exp: Math.floor(Date.now() / 1000) + 3600 }));
  TokenStorage.save(`h.${payload}.s`, 'refresh', {
    id: 7, email: 'member@example.com', displayName: 'Member', role: 'USER', createdAt: '2026-01-01T00:00:00Z',
  });
}

function batchItem(target: PersonalTarget) {
  return {
    target,
    personal: { inWatchlist: false, favorite: false, rating: null, watched: false, logCount: 0 },
    watchlistItemId: null,
    favoriteItemId: null,
    ratingId: null,
  };
}

describe('PersonalService batch hydration', () => {
  let service: PersonalService;
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  function create(signedIn = true): PersonalService {
    if (signedIn) signIn();
    service = TestBed.inject(PersonalService);
    return service;
  }

  it('does not issue guest requests', async () => {
    create(false);
    await firstValueFrom(service.hydrateMany([movie]));
    expect(service.status(movie)).toBe('unknown');
    http.expectNone(`${environment.apiUrl}/personal/batch`);
  });

  it('deduplicates and chunks requests at 50 targets', async () => {
    create();
    const targets = Array.from({ length: 121 }, (_, index) => ({
      mediaType: 'MOVIE' as const,
      tmdbId: index + 1,
    }));
    const done = firstValueFrom(service.hydrateMany([...targets, targets[0], targets[0]]));
    const requests = http.match(`${environment.apiUrl}/personal/batch`);
    expect(requests.map(request => request.request.body.targets.length)).toEqual([50, 50, 21]);
    for (const request of requests) {
      expect(request.request.method).toBe('POST');
      request.flush({ items: request.request.body.targets.map(batchItem) });
    }
    await done;
    expect(service.status(targets[0])).toBe('loaded');
    expect(service.status(targets[120])).toBe('loaded');
  });

  it('marks explicit false/null state loaded and seeds row ids', async () => {
    create();
    const done = firstValueFrom(service.hydrateMany([movie]));
    const request = http.expectOne(`${environment.apiUrl}/personal/batch`);
    request.flush({
      items: [{
        target: movie,
        personal: { inWatchlist: true, favorite: true, rating: 8, watched: true, logCount: 2 },
        watchlistItemId: 11,
        favoriteItemId: 12,
        ratingId: 13,
      }],
    });
    await done;

    expect(service.status(movie)).toBe('loaded');
    expect(service.value(movie)).toEqual({
      inWatchlist: true, favorite: true, rating: 8, watched: true, logCount: 2,
    });
    expect(service.rowIds(movie)).toEqual({ watchlistItemId: 11, favoriteItemId: 12, ratingId: 13 });
  });

  it('preserves full episode identity', async () => {
    create();
    const episode: PersonalTarget = { mediaType: 'EPISODE', tmdbId: 1399, seasonNumber: 0, episodeNumber: 2 };
    const done = firstValueFrom(service.hydrateMany([episode]));
    const request = http.expectOne(`${environment.apiUrl}/personal/batch`);
    expect(request.request.body.targets[0]).toEqual({
      mediaType: 'EPISODE', tmdbId: 1399, seasonNumber: 0, episodeNumber: 2,
    });
    request.flush({ items: [batchItem(episode)] });
    await done;
    expect(service.status(episode)).toBe('loaded');
    expect(service.status({ ...episode, episodeNumber: 3 })).toBe('unknown');
  });

  it('ignores a late batch response after reset', async () => {
    create();
    const done = firstValueFrom(service.hydrateMany([movie]));
    const request = http.expectOne(`${environment.apiUrl}/personal/batch`);
    service.reset();
    request.flush({ items: [batchItem(movie)] });
    await done;
    expect(service.state(movie)).toBeUndefined();
    expect(service.status(movie)).toBe('unknown');
  });

  it('does not let an older batch overwrite a newer mutation', async () => {
    create();
    const done = firstValueFrom(service.hydrateMany([movie]));
    const request = http.expectOne(`${environment.apiUrl}/personal/batch`);
    service.patch(movie, { watched: true, logCount: 4 });
    request.flush({ items: [batchItem(movie)] });
    await done;
    expect(service.value(movie).watched).toBe(true);
    expect(service.value(movie).logCount).toBe(4);
    expect(service.status(movie)).toBe('error');
  });

  it('marks failed chunks retryable', async () => {
    create();
    const done = firstValueFrom(service.hydrateMany([movie]));
    http.expectOne(`${environment.apiUrl}/personal/batch`).flush(
      { message: 'Unavailable' },
      { status: 503, statusText: 'Unavailable' },
    );
    await done;
    expect(service.status(movie)).toBe('error');
    expect(service.hydrationError(movie)).toBe('Unavailable');
  });
});
