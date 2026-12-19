import 'zone.js';
import 'zone.js/testing';
import { TestBed } from '@angular/core/testing';
import { provideZoneChangeDetection } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, ParamMap, Router, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { vi } from 'vitest';
import { Profile } from './profile';
import { TokenStorage } from '../../core/auth/token-storage';
import { environment } from '../../../environments/environment';
import { ProfileSummaryDto, PinnedFavoriteDto } from '../../core/models/profile.models';
import { FavoriteEntryDto } from '../../core/models/personal.models';
import { WatchlistEntryDto } from '../../core/models/watchlist.models';
import { WatchedEntryDto } from '../../core/models/watched.models';
import { ReviewDto } from '../../core/models/review.models';

const USER = { id: 7, email: 'private@example.com', displayName: 'Riste', role: 'USER', createdAt: '2026-01-01T00:00:00Z' };
const API = environment.apiUrl;

function pin(slotPosition: number, overrides: Partial<PinnedFavoriteDto> = {}): PinnedFavoriteDto {
  return {
    slotPosition, favoriteItemId: null, itemType: null, mediaType: null, tmdbId: null,
    detailId: null, title: null, subtitle: null, posterUrl: null, releaseDate: null,
    releaseYear: null, ...overrides,
  };
}

const summary: ProfileSummaryDto = {
  watchlistCount: 12,
  likesCount: 3,
  ratingsCount: 8,
  reviewsCount: 2,
  watchedCount: 21,
  watchedThisYearCount: 6,
  averageStars: 4.5,
  ratingDistribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0, 8: 1, 9: 1, 10: 0 },
  pinnedFavorites: [
    pin(1, { favoriteItemId: 42, itemType: 'MOVIE', mediaType: 'MOVIE', tmdbId: 550, detailId: 550, title: 'Fight Club', releaseDate: '1999-10-15', releaseYear: 1999 }),
    pin(2), pin(3), pin(4),
  ],
};

const favorite: FavoriteEntryDto = {
  id: 42, itemType: 'MOVIE', mediaType: 'MOVIE', tmdbId: 550, title: 'Fight Club',
  subtitle: null, posterUrl: '/fight.jpg', releaseDate: '1999-10-15', rating: 8.4,
  addedAt: '2026-12-01T10:00:00Z', detailId: 550, seasonNumber: null, episodeNumber: null,
};
const watchlistRow: WatchlistEntryDto = { ...favorite };
const watchedRow: WatchedEntryDto = {
  ...favorite,
  mediaType: 'MOVIE',
  rating: 1.2,
  watchedOn: '2026-12-18',
  watchedAt: '2026-12-18T10:00:00Z',
  hasReview: true,
  personal: { inWatchlist: false, favorite: true, rating: 9, watched: true, logCount: 2 },
};
const review: ReviewDto = {
  id: 901,
  itemType: 'MOVIE',
  mediaType: 'MOVIE',
  tmdbId: 550,
  authorId: 7,
  authorDisplayName: 'Riste',
  body: 'A real review with metadata supplied by the API.',
  score: 9,
  ratingStars: 4.5,
  watchedOn: '2026-12-17',
  rewatch: true,
  createdAt: '2026-12-17T00:00:00Z',
  updatedAt: '2026-12-17T00:00:00Z',
  mine: true,
  detailId: 550,
  seasonNumber: null,
  episodeNumber: null,
  entryType: 'REVIEW',
  title: 'Fight Club',
  subtitle: null,
  posterUrl: '/fight.jpg',
  releaseDate: '1999-10-15',
  releaseYear: 1999,
  liked: true,
};
const episodeReview: ReviewDto = {
  ...review,
  id: 902,
  itemType: 'EPISODE',
  mediaType: 'TV',
  tmdbId: 1396,
  detailId: 1396,
  title: 'Breaking Bad',
  subtitle: 'Pilot',
  posterUrl: null,
  releaseDate: '2008-01-20',
  releaseYear: 2008,
  seasonNumber: 1,
  episodeNumber: 2,
  entryType: 'REVIEW',
};
const watchEntry: ReviewDto = {
  ...review,
  id: 903,
  body: '',
  entryType: 'WATCH',
  ratingStars: 3.5,
  score: 7,
};

const paged = <T>(items: T[], page = 1, totalPages = 1, totalResults = items.length) => ({
  page, totalPages, items, totalResults,
});

describe('Profile page S6', () => {
  let http: HttpTestingController;
  let fixture: ReturnType<typeof TestBed.createComponent<Profile>>;
  let component: Profile;
  let element: HTMLElement;
  let url: BehaviorSubject<ParamMap>;

  beforeEach(async () => {
    localStorage.clear();
    url = new BehaviorSubject<ParamMap>(convertToParamMap({}));
    const payload = btoa(JSON.stringify({ sub: '7', exp: Math.floor(Date.now() / 1000) + 3600 }));
    TokenStorage.save(`h.${payload}.s`, 'r', USER as never);
    await TestBed.configureTestingModule({
      imports: [Profile],
      providers: [
        provideZoneChangeDetection(),
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap({}) }, queryParamMap: url.asObservable() },
        },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(Profile);
    component = fixture.componentInstance;
    element = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  afterEach(() => {
    http.match(() => true).forEach(request => {
      const path = request.request.url;
      if (path.endsWith('/profile/summary')) request.flush(summary);
      else if (path.endsWith('/watchlist/count') || path.endsWith('/favorites/count')) request.flush({ count: 0 });
      else if (path.endsWith('/personal/batch')) request.flush({ items: [] });
      else if (request.request.method === 'GET') request.flush(paged([]));
      else request.flush(null);
    });
    http.verify();
    vi.restoreAllMocks();
    localStorage.clear();
  });

  function respondSummary(body: ProfileSummaryDto = summary): void {
    http.expectOne(`${API}/profile/summary`).flush(body);
  }

  function respondOverview(options: {
    watched?: unknown[] | 'error';
    reviews?: unknown[] | 'error';
    watchlist?: unknown[] | 'error';
    diary?: unknown[] | 'error';
    summary?: ProfileSummaryDto;
  } = {}): void {
    respondSummary(options.summary ?? summary);
    const watched = http.expectOne(req => req.url === `${API}/watched` && req.method === 'GET');
    if (options.watched === 'error') watched.flush({ message: 'Watched preview down' }, { status: 500, statusText: 'Error' });
    else watched.flush(paged(options.watched ?? [watchedRow]));
    const reviews = http.expectOne(req => req.url === `${API}/reviews/mine` && req.method === 'GET');
    if (options.reviews === 'error') reviews.flush({ message: 'Reviews preview down' }, { status: 500, statusText: 'Error' });
    else reviews.flush(paged(options.reviews ?? [review]));
    const watchlist = http.expectOne(req => req.url === `${API}/watchlist` && req.method === 'GET');
    if (options.watchlist === 'error') watchlist.flush({ message: 'Watchlist preview down' }, { status: 500, statusText: 'Error' });
    else watchlist.flush(paged(options.watchlist ?? [watchlistRow]));
    const diary = http.expectOne(req => req.url === `${API}/diary` && req.method === 'GET');
    if (options.diary === 'error') diary.flush({ message: 'Diary preview down' }, { status: 500, statusText: 'Error' });
    else diary.flush(paged(options.diary ?? [review, watchEntry]));
    fixture.detectChanges();
  }

  function goTo(params: Record<string, string>, endpoint: string, body: object): TestRequest {
    url.next(convertToParamMap(params));
    fixture.detectChanges();
    const request = http.expectOne(req => req.url === `${API}${endpoint}` && req.method === 'GET');
    request.flush(body);
    fixture.detectChanges();
    return request;
  }

  it('uses canonical stats, hides email, renders four pins and keeps display-ready average scale', () => {
    respondOverview();
    const text = element.textContent ?? '';
    expect(text).toContain('Riste');
    expect(text).not.toContain(USER.email);
    expect(text).toContain('Watched');
    expect(text).toContain('This year');
    expect(element.querySelectorAll('.stat')).toHaveLength(4);
    expect(element.querySelectorAll('.pin-slot')).toHaveLength(4);
    expect(element.querySelector('app-ratings-histogram .average-number')?.textContent?.trim()).toBe('4.5');
    expect(element.querySelector('app-ratings-histogram')?.textContent).not.toContain('Community');
    expect(element.querySelectorAll('.tab')).toHaveLength(8);
    expect(element.querySelector('.tab.active')?.textContent).toContain('Profile');
    const recentReview = element.querySelector('.overview-review')!;
    expect(recentReview.textContent).toContain('Rewatched');
    expect(recentReview.querySelector('.overview-review-heart')?.getAttribute('aria-label')).toBe('Currently liked');
  });

  it('limits each overview collection and keeps section errors independent', () => {
    respondOverview({
      watched: Array.from({ length: 6 }, (_, index) => ({ ...watchedRow, id: index + 1 })),
      reviews: Array.from({ length: 5 }, (_, index) => ({ ...review, id: index + 1 })),
      watchlist: Array.from({ length: 6 }, (_, index) => ({ ...watchlistRow, id: index + 1 })),
      diary: Array.from({ length: 7 }, (_, index) => ({ ...review, id: index + 1 })),
    });
    expect(element.querySelectorAll('.overview-main .overview-posters app-media-card')).toHaveLength(4);
    expect(element.querySelectorAll('.overview-review')).toHaveLength(3);
    expect(element.querySelectorAll('.overview-side .overview-posters app-media-card')).toHaveLength(4);
    expect(element.querySelectorAll('.diary-preview-row')).toHaveLength(5);

    // A fresh component proves one failed preview does not blank the others.
    const second = TestBed.createComponent(Profile);
    second.detectChanges();
    const summaryRequest = http.expectOne(`${API}/profile/summary`);
    summaryRequest.flush(summary);
    http.expectOne(req => req.url === `${API}/watched`).flush({ message: 'Watched preview down' }, { status: 500, statusText: 'Error' });
    http.expectOne(req => req.url === `${API}/reviews/mine`).flush(paged([review]));
    http.expectOne(req => req.url === `${API}/watchlist`).flush(paged([watchlistRow]));
    http.expectOne(req => req.url === `${API}/diary`).flush(paged([review]));
    second.detectChanges();
    const secondElement = second.nativeElement as HTMLElement;
    expect(secondElement.textContent).toContain('Watched preview down');
    expect(secondElement.textContent).toContain('A real review with metadata');
    expect(secondElement.querySelectorAll('.overview-error')).toHaveLength(1);
  });

  it('loads watched markers with personal stars, current heart, hasReview and TMDB kept separate', () => {
    respondOverview();
    goTo({ tab: 'watched' }, '/watched', paged([watchedRow]));
    const card = element.querySelector('.watched-card')!;
    expect(card.querySelector('app-star-display .star-display')?.getAttribute('data-stars')).toBe('4.5');
    expect(card.querySelector('app-star-display .star-display')?.getAttribute('aria-label')).toBe('4.5 / 5 stars');
    expect(card.textContent).toContain('TMDB rating: 1.2');
    expect(card.querySelector('[data-has-review="true"]')).not.toBeNull();
    expect(card.querySelector('[data-liked="true"]')).not.toBeNull();
    const ratingFilter = element.querySelector('#watched-min-rating')!;
    expect(ratingFilter.textContent).toContain('4.5 / 5');
    expect(ratingFilter.textContent).not.toContain('/ 10');
    expect(http.expectOne(`${API}/personal/batch`).request.method).toBe('POST');
  });

  it('renders realistic REVIEW metadata, filters WATCH rows and preserves episode deep links', () => {
    respondOverview();
    goTo({ tab: 'reviews' }, '/reviews/mine', paged([review, episodeReview, watchEntry]));
    expect(element.querySelectorAll('.review-card')).toHaveLength(2);
    expect(element.textContent).toContain('A real review with metadata supplied by the API.');
    expect(element.textContent).toContain('Rewatched');
    expect(element.querySelector('.review-card img')?.getAttribute('src')).toBe('/fight.jpg');
    const episodeCard = [...element.querySelectorAll('.review-card')].find(card => card.textContent?.includes('Breaking Bad'))!;
    const link = episodeCard.querySelector<HTMLAnchorElement>('a.review-title')!;
    expect(link.getAttribute('href')).toContain('/tv/details/1396');
    expect(link.getAttribute('href')).toContain('seasonNumber=1');
    expect(link.getAttribute('href')).toContain('episodeNumber=2');
    expect(episodeCard.textContent).toContain('No poster');

    component.startEdit(review);
    fixture.detectChanges();
    const scoreEditor = element.querySelector('#edit-score-901')!;
    expect(scoreEditor.textContent).toContain('4.5 / 5');
    expect(element.textContent).toContain('Historical rating');
    expect(scoreEditor.textContent).not.toContain('Score (1–10)');
    component.cancelEdit();
  });

  it('groups diary by month, distinguishes REVIEW links from WATCH rows and sends exact filters', () => {
    respondOverview();
    const request = goTo(
      { tab: 'diary', year: '2026', mediaType: 'EPISODE', page: '2', campaign: 'keep' },
      '/diary',
      paged([
        { ...episodeReview, watchedOn: '2026-12-02' },
        { ...review, id: 904, watchedOn: '2026-12-01' },
        { ...watchEntry, watchedOn: '2026-11-30' },
      ], 2, 3),
    );
    expect(request.request.params.get('year')).toBe('2026');
    expect(request.request.params.get('mediaType')).toBe('EPISODE');
    expect(request.request.params.get('page')).toBe('2');
    expect(element.querySelectorAll('.diary-group')).toHaveLength(2);
    expect(element.textContent).toContain('December 2026');
    expect(element.textContent).toContain('November 2026');
    expect(element.querySelectorAll('.review-link')).toHaveLength(2);
    expect(element.querySelector('.diary-day')?.textContent?.trim()).toBe('2');
  });

  it('uses current paged Likes for pins, disables duplicates and unpin does not unlike', () => {
    respondOverview();
    component.openPinPicker(2);
    fixture.detectChanges();
    const request = http.expectOne(req => req.url === `${API}/favorites` && req.method === 'GET');
    request.flush(paged([
      favorite,
      { ...favorite, id: 44, tmdbId: 551, detailId: 551, title: 'Another Film' },
      { ...favorite, id: 43, itemType: 'EPISODE', mediaType: 'TV' },
    ]));
    fixture.detectChanges();
    expect(element.querySelectorAll('.pin-candidate')).toHaveLength(2);
    const pinButtons = [...element.querySelectorAll<HTMLButtonElement>('.pin-action')];
    expect(pinButtons[0].disabled).toBe(true);
    expect(pinButtons[0].textContent).toContain('Already pinned in slot 1');
    expect(pinButtons[1].disabled).toBe(false);
    pinButtons[1].click();
    const put = http.expectOne(`${API}/profile/favorites/2`);
    expect(put.request.method).toBe('PUT');
    expect(put.request.body).toEqual({ favoriteItemId: 44 });
    put.flush(pin(2, { favoriteItemId: 44, itemType: 'MOVIE', mediaType: 'MOVIE', tmdbId: 551, detailId: 551, title: 'Another Film' }));
    respondSummary();
    fixture.detectChanges();

    component.unpin(2);
    const deleteRequest = http.expectOne(`${API}/profile/favorites/2`);
    expect(deleteRequest.request.method).toBe('DELETE');
    deleteRequest.flush(null);
    respondSummary();
    http.expectNone(req => req.url === `${API}/favorites/42` && req.method === 'DELETE');
  });

  it('protects visible state from stale tab responses and resets page while preserving compatible query params', () => {
    respondOverview();
    url.next(convertToParamMap({ tab: 'watched', page: '2', campaign: 'keep', mediaType: 'MOVIE' }));
    fixture.detectChanges();
    const stale = http.expectOne(req => req.url === `${API}/watched`);
    url.next(convertToParamMap({ tab: 'diary', year: '2026', campaign: 'keep' }));
    fixture.detectChanges();
    const current = http.expectOne(req => req.url === `${API}/diary`);
    current.flush(paged([{ ...review, id: 999, title: 'Current diary row' }]));
    fixture.detectChanges();
    stale.flush(paged([{ ...watchedRow, title: 'Stale watched row' }]));
    fixture.detectChanges();
    expect(component.tab).toBe('diary');
    expect(element.textContent).toContain('Current diary row');
    expect(element.textContent).not.toContain('Stale watched row');

    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    component.setYear('2025');
    expect(navigate).toHaveBeenLastCalledWith([], expect.objectContaining({
      queryParams: expect.objectContaining({ tab: 'diary', year: '2025', campaign: 'keep' }),
    }));
    expect(navigate.mock.calls.at(-1)?.[1]?.queryParams?.['page']).toBeUndefined();
  });

  it('shows pin replacement conflicts and warns before unliking a pinned title', () => {
    respondOverview();
    component.openPinPicker(1);
    fixture.detectChanges();
    http.expectOne(req => req.url === `${API}/favorites` && req.method === 'GET').flush(paged([
      { ...favorite, id: 44, tmdbId: 551, detailId: 551, title: 'Another Film' },
    ]));
    fixture.detectChanges();
    element.querySelector<HTMLButtonElement>('.pin-action')!.click();
    http.expectOne(`${API}/profile/favorites/1`).flush(
      { message: 'This favorite is already pinned in slot 3' },
      { status: 409, statusText: 'Conflict' },
    );
    fixture.detectChanges();
    expect(element.textContent).toContain('This favorite is already pinned in slot 3');
    expect(element.querySelector<HTMLButtonElement>('.pin-action')!.disabled).toBe(false);
    component.closePinPicker();

    goTo({ tab: 'likes' }, '/favorites', paged([favorite]));
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    element.querySelector<HTMLButtonElement>('.remove-btn')!.click();
    expect(confirm).toHaveBeenCalled();
    http.expectNone(req => req.url === `${API}/favorites/42` && req.method === 'DELETE');
  });

  it('loads the Likes tab and redirects the standalone Watchlist tab with compatible params', () => {
    respondOverview();
    goTo({ tab: 'likes' }, '/favorites', paged([favorite]));
    expect(component.tab).toBe('likes');
    expect(element.querySelector('.tab.active')?.textContent).toContain('Likes');
    expect(element.querySelectorAll('app-watchlist-card')).toHaveLength(1);

    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    url.next(convertToParamMap({ tab: 'watchlist', type: 'TV', campaign: 'keep' }));
    fixture.detectChanges();
    expect(navigate).toHaveBeenCalledWith(['/watchlist'], expect.objectContaining({
      queryParams: { type: 'TV', campaign: 'keep' }, replaceUrl: true,
    }));
  });

  it('accepts legacy favorites, ratings and overview query aliases', () => {
    respondOverview();
    goTo({ tab: 'favorites' }, '/favorites', paged([favorite]));
    expect(component.tab).toBe('likes');
    goTo({ tab: 'ratings' }, '/watched', paged([watchedRow]));
    expect(component.tab).toBe('watched');
    http.expectOne(`${API}/personal/batch`).flush({ items: [] });
    goTo({ tab: 'overview' }, '/watched', paged([]));
    // Overview is the default section; its four independent preview reads follow.
    http.expectOne(req => req.url === `${API}/reviews/mine`).flush(paged([]));
    http.expectOne(req => req.url === `${API}/watchlist`).flush(paged([]));
    http.expectOne(req => req.url === `${API}/diary`).flush(paged([]));
    expect(component.tab).toBe('profile');
  });

  it('edits an owned review through ReviewService and refreshes reviews, summary and diary', () => {
    respondOverview();
    goTo({ tab: 'reviews' }, '/reviews/mine', paged([review]));
    element.querySelector<HTMLButtonElement>('.edit-review')!.click();
    component.editBody = 'Updated by the author';
    component.saveReview();

    const update = http.expectOne(`${API}/reviews/901`);
    expect(update.request.method).toBe('PUT');
    expect(update.request.body).toMatchObject({
      mediaType: 'MOVIE', tmdbId: 550, body: 'Updated by the author', score: 9,
    });
    update.flush({ ...review, body: 'Updated by the author' });
    respondSummary();
    http.expectOne(req => req.url === `${API}/reviews/mine`).flush(paged([{ ...review, body: 'Updated by the author' }]));
    http.expectOne(req => req.url === `${API}/diary`).flush(paged([{ ...review, body: 'Updated by the author' }]));
    fixture.detectChanges();
    expect(element.textContent).toContain('Updated by the author');
  });

  it('deletes an owned review after confirmation and refreshes diary and summary', () => {
    respondOverview();
    goTo({ tab: 'reviews' }, '/reviews/mine', paged([review]));
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    element.querySelector<HTMLButtonElement>('.delete-review')!.click();
    const remove = http.expectOne(`${API}/reviews/901`);
    expect(remove.request.method).toBe('DELETE');
    remove.flush(null);
    respondSummary();
    http.expectOne(req => req.url === `${API}/reviews/mine`).flush(paged([]));
    http.expectOne(req => req.url === `${API}/diary`).flush(paged([]));
    fixture.detectChanges();
    expect(element.textContent).toContain('No reviews yet');
  });

  it('supports arrow, Home and End tab keyboard navigation and skips Phase 4 hooks', () => {
    respondOverview();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const active = element.querySelector<HTMLButtonElement>('.tab.active')!;
    active.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
    expect(navigate).toHaveBeenCalledWith([], expect.objectContaining({
      queryParams: expect.objectContaining({ tab: 'likes' }),
    }));
    expect(navigate.mock.calls.some(call => (call[1]?.queryParams as Record<string, string> | undefined)?.['tab'] === 'network')).toBe(false);
  });

  it('shows summary and active-section errors independently with retry', () => {
    respondSummary();
    http.expectOne(req => req.url === `${API}/watched`).flush({ message: 'Watched preview down' }, { status: 500, statusText: 'Error' });
    http.expectOne(req => req.url === `${API}/reviews/mine`).flush(paged([]));
    http.expectOne(req => req.url === `${API}/watchlist`).flush(paged([]));
    http.expectOne(req => req.url === `${API}/diary`).flush(paged([]));
    fixture.detectChanges();
    expect(element.textContent).toContain('Watched preview down');
    expect(element.querySelectorAll('.tab')).toHaveLength(8);

    expect(element.querySelector('.retry-btn, .overview-retry')).not.toBeNull();
    goTo({ tab: 'reviews' }, '/reviews/mine', paged([]));
    expect(element.textContent).toContain('No reviews yet');
  });
});
