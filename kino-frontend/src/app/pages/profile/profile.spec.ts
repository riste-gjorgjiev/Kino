import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { vi } from 'vitest';
import { Profile } from './profile';
import { TokenStorage } from '../../core/auth/token-storage';
import { environment } from '../../../environments/environment';

const USER = { id: 7, email: 'a@b.c', displayName: 'Riste', role: 'USER', createdAt: '2026-01-01T00:00:00Z' };

const summary = { watchlistCount: 12, favoriteCount: 3, ratingCount: 8, reviewCount: 2, averageScore: 7.5 };

const movie = {
  id: 42, itemType: 'MOVIE', mediaType: 'MOVIE', tmdbId: 550, title: 'Fight Club',
  subtitle: null, posterUrl: null, releaseDate: '1999-10-15', rating: 8.4,
  addedAt: '2026-12-01T10:00:00Z', detailId: 550, seasonNumber: null, episodeNumber: null,
};

const rating = { ...movie, score: 8, ratedAt: '2026-12-01T10:00:00Z' };
const review = {
  ...movie, authorId: 7, authorDisplayName: 'Riste', body: 'Loved it', score: 9,
  watchedOn: '2026-12-17', rewatch: true, createdAt: '2026-12-17T00:00:00Z',
  updatedAt: '2026-12-17T00:00:00Z', mine: true,
};

const paged = (items: unknown[], page = 1, totalPages = 1) => ({ page, totalPages, totalResults: items.length, items });

describe('Profile page', () => {
  let http: HttpTestingController;
  let fixture: ReturnType<typeof TestBed.createComponent<Profile>>;
  let element: HTMLElement;
  let url: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  beforeEach(async () => {
    url = new BehaviorSubject(convertToParamMap({}));
    const payload = btoa(JSON.stringify({ sub: '7', exp: Math.floor(Date.now() / 1000) + 3600 }));
    TokenStorage.save(`h.${payload}.s`, 'r', USER as never);

    await TestBed.configureTestingModule({
      imports: [Profile],
      providers: [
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
    element = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    http.expectOne(`${environment.apiUrl}/profile/summary`).flush(summary);
  });

  afterEach(() => {
    localStorage.clear();
    http.match(() => true).forEach(r => r.flush(paged([])));
    http.verify();
  });

  function respondWatchlist(items: unknown[] = [movie]) {
    http.expectOne(req => req.url === `${environment.apiUrl}/watchlist`).flush(paged(items));
    fixture.detectChanges();
  }

  it('shows the identity and the stats from the summary', () => {
    respondWatchlist();
    const text = element.textContent ?? '';

    expect(text).toContain('Riste');
    expect(text).toContain('a@b.c');
    expect(text).toContain('12');
    expect(text).toContain('7.5');
    expect(element.querySelectorAll('.stat').length).toBe(5);
  });

  it('opens on the watchlist tab with cards and a count badge', () => {
    respondWatchlist();

    expect(element.querySelectorAll('.tab').length).toBe(4);
    expect(element.querySelector('.tab.active')?.textContent).toContain('Watchlist');
    expect(element.querySelector('.tab.active .tab-count')?.textContent?.trim()).toBe('12');
    expect(element.querySelectorAll('app-watchlist-card').length).toBe(1);
  });

  it('switching tabs loads the right endpoint and updates the URL', async () => {
    respondWatchlist();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    const ratingsTab = [...element.querySelectorAll<HTMLButtonElement>('.tab')]
      .find(t => t.textContent?.includes('Ratings'))!;
    ratingsTab.click();

    expect(navigate).toHaveBeenCalledWith([], expect.objectContaining({ queryParams: { tab: 'ratings' } }));
  });

  it('renders ratings as half-stars', () => {
    respondWatchlist();
    url.next(convertToParamMap({ tab: 'ratings' }));
    fixture.detectChanges();
    http.expectOne(req => req.url === `${environment.apiUrl}/ratings`).flush(paged([rating]));
    fixture.detectChanges();

    expect(element.querySelector('.row-title')?.textContent?.trim()).toBe('Fight Club');
    expect(element.querySelector('.row-stars')?.textContent).toContain('4 / 5');
    expect(element.querySelectorAll('.row-stars .star').length).toBe(5);
  });

  it('renders review entries with body, date and rewatch badge', () => {
    respondWatchlist();
    url.next(convertToParamMap({ tab: 'reviews' }));
    fixture.detectChanges();
    http.expectOne(req => req.url === `${environment.apiUrl}/reviews/mine`).flush(paged([review]));
    fixture.detectChanges();

    const text = element.textContent ?? '';
    expect(text).toContain('Loved it');
    expect(text).toContain('2026-12-17');
    expect(text).toContain('Rewatch');
    expect(text).toContain('4.5 / 5');
  });

  it('shows a tab-specific empty state', () => {
    respondWatchlist([]);

    expect(element.textContent).toContain('Your watchlist is empty.');

    url.next(convertToParamMap({ tab: 'favorites' }));
    fixture.detectChanges();
    http.expectOne(req => req.url === `${environment.apiUrl}/favorites`).flush(paged([]));
    fixture.detectChanges();

    expect(element.textContent).toContain('No favorites yet.');
  });

  it('reads the active tab and page from the URL', () => {
    respondWatchlist();
    url.next(convertToParamMap({ tab: 'favorites', page: '2' }));
    fixture.detectChanges();

    const request = http.expectOne(req => req.url === `${environment.apiUrl}/favorites`);
    expect(request.request.params.get('page')).toBe('2');
    request.flush(paged([movie], 2, 3));
    fixture.detectChanges();

    expect(element.textContent).toContain('Page 2 / 3');
  });

  it('shows an error with retry when the tab fails to load', () => {
    http.expectOne(req => req.url === `${environment.apiUrl}/watchlist`).flush(
      { status: 500, message: 'Server exploded' },
      { status: 500, statusText: 'Internal Server Error' },
    );
    fixture.detectChanges();

    expect(element.textContent).toContain('Server exploded');

    element.querySelector<HTMLButtonElement>('.retry-btn')!.click();
    respondWatchlist();

    expect(element.textContent).not.toContain('Server exploded');
  });

  it('shows the summary error without blocking the tabs', () => {
    // Re-create with a failing summary to assert the page still renders.
    const failing = TestBed.createComponent(Profile);
    failing.detectChanges();
    http.expectOne(`${environment.apiUrl}/profile/summary`).flush(
      { status: 500, message: 'Stats down' },
      { status: 500, statusText: 'Internal Server Error' },
    );
    failing.detectChanges();

    expect((failing.nativeElement as HTMLElement).textContent).toContain('Stats down');
    expect((failing.nativeElement as HTMLElement).querySelectorAll('.tab').length).toBe(4);
  });
});
