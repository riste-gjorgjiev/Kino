import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { firstValueFrom } from 'rxjs';
import { PersonalActionsService } from './personal-actions.service';
import { PersonalService } from './personal.service';
import { RatingSummaryService } from '../ratings/rating-summary.service';
import { PersonalRowIds, PersonalTarget } from '../models/personal.models';
import { RatingSummaryTarget } from '../models/rating-summary.models';
import { PersonalState } from '../models/watchlist.models';
import { TokenStorage } from '../auth/token-storage';
import { environment } from '../../../environments/environment';

const movie = { mediaType: 'MOVIE' as const, tmdbId: 550 };
const empty: PersonalState = { inWatchlist: false, favorite: false, rating: null, watched: false, logCount: 0 };

function signIn(): void {
  const payload = btoa(JSON.stringify({ sub: '7', exp: Math.floor(Date.now() / 1000) + 3600 }));
  TokenStorage.save(`h.${payload}.s`, 'refresh', {
    id: 7, email: 'member@example.com', displayName: 'Member', role: 'USER', createdAt: '2026-01-01T00:00:00Z',
  });
}

describe('PersonalActionsService', () => {
  let actions: PersonalActionsService;
  let personal: PersonalService;
  let summaries: RatingSummaryService;
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    signIn();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    personal = TestBed.inject(PersonalService);
    summaries = TestBed.inject(RatingSummaryService);
    actions = TestBed.inject(PersonalActionsService);
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  async function hydrate(
    target: PersonalTarget,
    state: Partial<PersonalState> = {},
    ids: PersonalRowIds = { watchlistItemId: null, favoriteItemId: null, ratingId: null },
  ): Promise<void> {
    const done = firstValueFrom(personal.hydrateMany([target]));
    const request = http.expectOne(`${environment.apiUrl}/personal/batch`);
    request.flush({
      items: [{ target, personal: { ...empty, ...state }, ...ids }],
    });
    await done;
  }

  async function loadSummary(target: RatingSummaryTarget = movie): Promise<void> {
    const done = firstValueFrom(summaries.load(target));
    http.expectOne(`${environment.apiUrl}/ratings/${target.mediaType}/${target.tmdbId}/summary`).flush({
      averageStars: 4, totalRatings: 2, totalWatches: 3, totalLikes: 1,
      distribution: { '8': 2 },
    });
    await done;
  }

  it('rates optimistically, reconciles ids and refreshes exact aggregates', async () => {
    await hydrate(movie, { inWatchlist: true }, { watchlistItemId: 4, favoriteItemId: null, ratingId: null });
    await loadSummary();

    const done = firstValueFrom(actions.rate(movie, 8));
    expect(personal.value(movie)).toMatchObject({ rating: 8, watched: true, inWatchlist: false });
    expect(actions.isPending(movie)).toBe(true);

    http.expectOne(`${environment.apiUrl}/ratings`).flush({ id: 19, score: 8 });
    await done;
    expect(personal.value(movie)).toMatchObject({ rating: 8, watched: true, inWatchlist: false });
    expect(personal.rowIds(movie).ratingId).toBe(19);
    expect(actions.isPending(movie)).toBe(false);
    http.expectOne(`${environment.apiUrl}/watchlist/count`).flush({ count: 0 });
    http.expectOne(`${environment.apiUrl}/ratings/MOVIE/550/summary`).flush({
      averageStars: 4.5, totalRatings: 3, totalWatches: 3, totalLikes: 1, distribution: { '8': 3 },
    });
  });

  it('rolls back the complete personal snapshot and ids on failure', async () => {
    await hydrate(movie,
      { inWatchlist: true, favorite: true, rating: 4, watched: true, logCount: 2 },
      { watchlistItemId: 4, favoriteItemId: 5, ratingId: 6 });
    const before = personal.capture(movie);

    const done = firstValueFrom(actions.rate(movie, 10));
    http.expectOne(`${environment.apiUrl}/ratings`).flush(
      { message: 'Failed' }, { status: 500, statusText: 'Failed' },
    );
    await expect(done).rejects.toThrow();

    expect(personal.capture(movie)).toEqual(before);
    expect(actions.isPending(movie)).toBe(false);
    http.expectNone(`${environment.apiUrl}/ratings/MOVIE/550/summary`);
  });

  it('does not refresh community watches for a current-marker eye toggle', async () => {
    await hydrate(movie);
    await loadSummary();
    const done = firstValueFrom(actions.toggleWatched(movie));
    expect(personal.value(movie).watched).toBe(true);
    http.expectOne(`${environment.apiUrl}/watched`).flush({
      target: movie,
      snapshot: { title: 'Movie', subtitle: null, posterUrl: null, releaseDate: null, rating: null },
      personal: { ...empty, watched: true },
    });
    await done;
    http.expectOne(`${environment.apiUrl}/watchlist/count`).flush({ count: 0 });
    http.expectNone(`${environment.apiUrl}/ratings/MOVIE/550/summary`);
    expect(summaries.state(movie).data?.totalWatches).toBe(3);
  });

  it('never invalidates a parent TV summary for an episode rating', async () => {
    const episode: PersonalTarget = { mediaType: 'EPISODE', tmdbId: 1399, seasonNumber: 1, episodeNumber: 2 };
    const show = { mediaType: 'TV' as const, tmdbId: 1399 };
    await hydrate(episode);
    await loadSummary(show);

    const done = firstValueFrom(actions.rate(episode, 8));
    http.expectOne(`${environment.apiUrl}/ratings`).flush({ id: 20, score: 8 });
    await done;
    http.expectOne(`${environment.apiUrl}/watchlist/count`).flush({ count: 0 });
    http.expectNone(`${environment.apiUrl}/ratings/TV/1399/summary`);
  });

  it('captures a hydrated row id before optimistic removal clears local state', async () => {
    await hydrate(movie, { favorite: true }, { watchlistItemId: null, favoriteItemId: 42, ratingId: null });
    await loadSummary();

    const done = firstValueFrom(actions.toggleFavorite(movie));
    expect(personal.value(movie).favorite).toBe(false);
    const request = http.expectOne(`${environment.apiUrl}/favorites/42`);
    expect(request.request.method).toBe('DELETE');
    request.flush(null);
    await done;

    expect(personal.rowIds(movie).favoriteItemId).toBeNull();
    http.expectOne(`${environment.apiUrl}/favorites/count`).flush({ count: 0 });
    http.expectOne(`${environment.apiUrl}/ratings/MOVIE/550/summary`).flush({
      averageStars: 4, totalRatings: 2, totalWatches: 3, totalLikes: 0, distribution: { '8': 2 },
    });
  });

  it('blocks duplicate writes for the same full target', async () => {
    await hydrate(movie);
    const first = firstValueFrom(actions.rate(movie, 8));
    const second = firstValueFrom(actions.rate(movie, 10));
    await expect(second).rejects.toThrow();
    http.expectOne(`${environment.apiUrl}/ratings`).flush({ id: 21, score: 8 });
    await first;
    http.expectOne(`${environment.apiUrl}/watchlist/count`).flush({ count: 0 });
  });
});
