import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { firstValueFrom } from 'rxjs';
import { LogService } from './log.service';
import { PersonalService } from '../personal/personal.service';
import { WatchedService } from '../watched/watched.service';
import { environment } from '../../../environments/environment';
import { TokenStorage } from '../auth/token-storage';

const target = { mediaType: 'EPISODE' as const, tmdbId: 1396, seasonNumber: 1, episodeNumber: 2 };
const response = {
  target,
  snapshot: { title: 'Breaking Bad — Episode Two', subtitle: 'S1E2', posterUrl: null, releaseDate: '2008-01-21', rating: 9 },
  personal: { inWatchlist: false, favorite: true, rating: 9, watched: true, logCount: 2 },
  diaryEntry: null,
  diaryEntryType: 'WATCH',
  removedFromWatchlist: true,
};

describe('LogService', () => {
  let service: LogService;
  let personal: PersonalService;
  let watched: WatchedService;
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    const payload = btoa(JSON.stringify({ sub: '7', exp: Math.floor(Date.now() / 1000) + 3600 }));
    TokenStorage.save(`h.${payload}.s`, 'refresh', {
      id: 7, email: 'member@example.com', displayName: 'Member', role: 'USER', createdAt: '2026-01-01T00:00:00Z',
    });
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(LogService);
    personal = TestBed.inject(PersonalService);
    watched = TestBed.inject(WatchedService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  it('sends one atomic request and seeds the authoritative response', async () => {
    const done = firstValueFrom(service.create({
      ...target,
      watchedOn: '2026-12-18',
      rewatch: true,
      rating: 9,
      clearRating: false,
      favorite: true,
      reviewBody: '',
    }));
    const request = http.expectOne(`${environment.apiUrl}/logs`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toMatchObject({
      mediaType: 'EPISODE', tmdbId: 1396, seasonNumber: 1, episodeNumber: 2,
      rating: 9, clearRating: false, favorite: true, reviewBody: '',
    });
    request.flush(response);
    await done;

    const hydration = http.expectOne(`${environment.apiUrl}/personal/batch`);
    expect(hydration.request.method).toBe('POST');
    expect(hydration.request.body.targets).toEqual([{
      mediaType: 'EPISODE', tmdbId: 1396, seasonNumber: 1, episodeNumber: 2,
    }]);
    hydration.flush({
      items: [{
        target,
        personal: response.personal,
        watchlistItemId: null,
        favoriteItemId: 77,
        ratingId: 88,
      }],
    });

    expect(personal.value(target)).toEqual(response.personal);
    expect(personal.rowIds(target)).toEqual({ watchlistItemId: null, favoriteItemId: 77, ratingId: 88 });
    expect(watched.isWatched(target)).toBe(true);
    expect(watched.logCount(target)).toBe(2);
    http.expectOne(`${environment.apiUrl}/watchlist/count`).flush({ count: 0 });
    http.expectOne(`${environment.apiUrl}/favorites/count`).flush({ count: 1 });
  });
});
