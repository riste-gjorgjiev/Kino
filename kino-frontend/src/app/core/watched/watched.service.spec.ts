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
});
