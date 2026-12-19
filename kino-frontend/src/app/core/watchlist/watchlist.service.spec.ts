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

  it('distinguishes a new 201 save from an idempotent 200 existing row', async () => {
    const target = { mediaType: 'MOVIE' as const, tmdbId: 550 };
    const created = firstValueFrom(service.addDetailed(target));
    http.expectOne(`${environment.apiUrl}/watchlist`).flush(movie, { status: 201, statusText: 'Created' });
    await expect(created).resolves.toEqual({ entry: movie, created: true });

    const existing = firstValueFrom(service.addDetailed(target));
    http.expectOne(`${environment.apiUrl}/watchlist`).flush(movie, { status: 200, statusText: 'OK' });
    await expect(existing).resolves.toEqual({ entry: movie, created: false });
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

  it('listed rows carry their ids, so remove works without adding first', async () => {
    const listed = firstValueFrom(service.list());
    http.expectOne(req => req.url === `${environment.apiUrl}/watchlist`)
      .flush({ page: 1, totalPages: 1, items: [movie, episode], totalResults: 2 });
    await listed;

    const removed = firstValueFrom(service.remove({ mediaType: 'MOVIE', tmdbId: 550 }));
    const request = http.expectOne(`${environment.apiUrl}/watchlist/42`);
    expect(request.request.method).toBe('DELETE');
    request.flush(null);
    await removed;

    expect(service.isSaved({ mediaType: 'MOVIE', tmdbId: 550 })).toBe(false);
    expect(service.isSaved(targetOf(episode))).toBe(true);
  });

  it('removeById deletes the given row and clears its saved state', async () => {
    const target = targetOf(episode);
    service.seed(target, true, 43);

    const removed = firstValueFrom(service.removeById(43, target));
    const request = http.expectOne(`${environment.apiUrl}/watchlist/43`);
    expect(request.request.method).toBe('DELETE');
    request.flush(null);
    await removed;

    expect(service.isSaved(target)).toBe(false);
  });

  it('an unfiltered page preserves valid keys hydrated outside that page', async () => {
    service.seed({ mediaType: 'TV', tmdbId: 99 }, true, 1);

    const listed = firstValueFrom(service.list());
    http.expectOne(req => req.url === `${environment.apiUrl}/watchlist`)
      .flush({ page: 1, totalPages: 1, items: [movie], totalResults: 1 });
    await listed;

    expect(service.isSaved({ mediaType: 'TV', tmdbId: 99 })).toBe(true);
    expect(service.isSaved({ mediaType: 'MOVIE', tmdbId: 550 })).toBe(true);
  });

  it('loadCount exposes the server total and a filtered first page refreshes it', async () => {
    service.loadCount();
    http.expectOne(`${environment.apiUrl}/watchlist/count`).flush({ count: 23 });
    expect(service.count()).toBe(23);
    expect(service.countLoaded()).toBe(true);
    expect(service.countLoaded()).toBe(true);

    const listed = firstValueFrom(service.list(1, 'MOVIE'));
    http.expectOne(req => req.url === `${environment.apiUrl}/watchlist`)
      .flush({ page: 1, totalPages: 1, items: [movie], totalResults: 1 });
    await listed;
    http.expectOne(`${environment.apiUrl}/watchlist/count`).flush({ count: 24 });
    expect(service.count()).toBe(24);
  });

  it('count falls back to locally known titles until the server answers', () => {
    service.seed({ mediaType: 'MOVIE', tmdbId: 550 }, true, 42);
    expect(service.countLoaded()).toBe(false);
    expect(service.count()).toBe(1);
  });

  it('reset forgets the server count too', () => {
    service.loadCount();
    http.expectOne(`${environment.apiUrl}/watchlist/count`).flush({ count: 23 });

    service.reset();

    expect(service.countLoaded()).toBe(false);
    expect(service.count()).toBe(0);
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
