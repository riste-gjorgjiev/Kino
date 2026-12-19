import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { firstValueFrom } from 'rxjs';
import { WatchedService } from './watched.service';
import { environment } from '../../../environments/environment';

const target = { mediaType: 'EPISODE' as const, tmdbId: 1396, seasonNumber: 1, episodeNumber: 2 };

describe('WatchedService', () => {
  let service: WatchedService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(WatchedService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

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
});
