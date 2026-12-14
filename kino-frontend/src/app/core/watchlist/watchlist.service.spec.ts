import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { firstValueFrom } from 'rxjs';
import { WatchlistService, targetOf } from './watchlist.service';
import { WatchlistEntryDto } from '../models/watchlist.models';
import { environment } from '../../../environments/environment';

const movie: WatchlistEntryDto = {
  id: 42,
  itemType: 'MOVIE',
  mediaType: 'MOVIE',
  tmdbId: 550,
  title: 'Fight Club',
  subtitle: null,
  posterUrl: null,
  releaseDate: '1999-10-15',
  rating: 8.4,
  addedAt: '2026-12-01T10:00:00Z',
  detailId: 550,
  seasonNumber: null,
  episodeNumber: null,
};

const episode: WatchlistEntryDto = {
  ...movie,
  id: 43,
  itemType: 'EPISODE',
  mediaType: 'TV',
  tmdbId: 1396,
  title: 'Breaking Bad — Pilot',
  subtitle: 'S1E1',
  detailId: 1396,
  seasonNumber: 1,
  episodeNumber: 1,
};

describe('WatchlistService', () => {
  let service: WatchlistService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [WatchlistService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(WatchlistService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('tracks saved state after a successful add and seeds the row id', async () => {
    const saved = firstValueFrom(
      service.add({ mediaType: 'MOVIE', tmdbId: 550 }),
    );
    const request = http.expectOne(`${environment.apiUrl}/watchlist`);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({
      mediaType: 'MOVIE',
      tmdbId: 550,
      seasonNumber: null,
      episodeNumber: null,
    });
    request.flush(movie);
    await saved;

    expect(service.isSaved({ mediaType: 'MOVIE', tmdbId: 550 })).toBe(true);
    expect(service.count()).toBe(1);
  });

  it('remove deletes by the id captured when the title was added', async () => {
    const added = firstValueFrom(service.add({ mediaType: 'MOVIE', tmdbId: 550 }));
    http.expectOne(`${environment.apiUrl}/watchlist`).flush(movie);
    await added;

    const removed = firstValueFrom(service.remove({ mediaType: 'MOVIE', tmdbId: 550 }));
    const request = http.expectOne(`${environment.apiUrl}/watchlist/42`);
    expect(request.request.method).toBe('DELETE');
    request.flush(null);
    await removed;

    expect(service.isSaved({ mediaType: 'MOVIE', tmdbId: 550 })).toBe(false);
  });

  it('remove fails locally when the id is unknown (e.g. seeded from details)', async () => {
    service.seed({ mediaType: 'MOVIE', tmdbId: 550 }, true);

    await expect(
      firstValueFrom(service.remove({ mediaType: 'MOVIE', tmdbId: 550 })),
    ).rejects.toThrow();
    http.expectNone(`${environment.apiUrl}/watchlist/undefined`);
  });

  it('seed can mark a title saved or not saved', () => {
    service.seed({ mediaType: 'TV', tmdbId: 1396 }, true);
    expect(service.isSaved({ mediaType: 'TV', tmdbId: 1396 })).toBe(true);

    service.seed({ mediaType: 'TV', tmdbId: 1396 }, false);
    expect(service.isSaved({ mediaType: 'TV', tmdbId: 1396 })).toBe(false);
  });

  it('episodes are keyed by show, season and episode', () => {
    const target = { mediaType: 'EPISODE' as const, tmdbId: 1396, seasonNumber: 1, episodeNumber: 2 };
    service.seed(target, true);

    expect(service.isSaved(target)).toBe(true);
    expect(service.isSaved({ mediaType: 'EPISODE', tmdbId: 1396, seasonNumber: 1, episodeNumber: 3 })).toBe(false);
    expect(service.isSaved({ mediaType: 'TV', tmdbId: 1396 })).toBe(false);
  });

  it('list sends filters and seeds button state from the first page', async () => {
    const listed = firstValueFrom(service.list(1, null, 'added', 'desc'));
    const request = http.expectOne(req => req.url === `${environment.apiUrl}/watchlist`);
    expect(request.request.params.get('page')).toBe('1');
    expect(request.request.params.get('sortBy')).toBe('added');
    expect(request.request.params.has('itemType')).toBe(false);
    request.flush({ page: 1, totalPages: 1, items: [movie, episode], totalResults: 2 });
    await listed;

    expect(service.isSaved({ mediaType: 'MOVIE', tmdbId: 550 })).toBe(true);
    expect(service.isSaved({ mediaType: 'EPISODE', tmdbId: 1396, seasonNumber: 1, episodeNumber: 1 })).toBe(true);
  });

  it('list passes the item type filter through', () => {
    const listed = firstValueFrom(service.list(2, 'MOVIE', 'title', 'asc'));
    const request = http.expectOne(req => req.url === `${environment.apiUrl}/watchlist`);
    expect(request.request.params.get('itemType')).toBe('MOVIE');
    expect(request.request.params.get('page')).toBe('2');
    request.flush({ page: 2, totalPages: 2, items: [], totalResults: 0 });
    return listed;
  });

  it('reset forgets everything (sign-out)', () => {
    service.seed({ mediaType: 'MOVIE', tmdbId: 550 }, true);

    service.reset();

    expect(service.count()).toBe(0);
    expect(service.isSaved({ mediaType: 'MOVIE', tmdbId: 550 })).toBe(false);
  });

  it('targetOf maps rows back to save targets', () => {
    expect(targetOf(movie)).toEqual({ mediaType: 'MOVIE', tmdbId: 550 });
    expect(targetOf(episode)).toEqual({ mediaType: 'EPISODE', tmdbId: 1396, seasonNumber: 1, episodeNumber: 1 });
  });
});
