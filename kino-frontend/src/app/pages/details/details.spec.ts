import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { of } from 'rxjs';
import { Details } from './details';
import { KinoApiService } from '../../kino-api.service';
import { TokenStorage } from '../../core/auth/token-storage';
import { environment } from '../../../environments/environment';
import { MediaDetailsDto } from '../../core/models/media-details-dto';
import { By } from '@angular/platform-browser';

const fakeDetails: MediaDetailsDto = {
  id: 1,
  mediaType: 'MOVIE',
  title: 'Test Movie',
  tagline: 'A test tagline',
  overview: 'Overview',
  posterUrl: null,
  backdropUrl: null,
  rating: 7.5,
  date: '2026-01-02',
  genres: ['Drama'],
  runtimeMinutes: 125,
  status: 'Released',
  originalLanguage: 'en',
  creator: null,
  directors: ['Legacy Director'],
  crew: [{
    role: 'Director',
    members: [{ id: 10, name: 'Linked Director', job: 'Director', department: 'Directing', profileUrl: null }],
  }],
  spokenLanguages: ['English'],
  productionCountries: ['United States'],
  imdbId: 'tt0000001',
  cast: [{ id: 20, name: 'Actor', character: 'Role', profileUrl: null }],
  videos: [],
  keywords: [{ id: 1, name: 'test-keyword' }],
  recommendations: [
    { id: 2, mediaType: 'MOVIE', title: 'Rec', posterUrl: '/p.jpg', rating: 7, date: '2024-01-01' },
  ],
  personal: null,
};

const reviewPage = {
  page: 1, totalPages: 1, totalResults: 0, items: [],
  summary: { count: 0, averageScore: null },
};

const emptySummary = {
  averageStars: null,
  totalRatings: 0,
  totalWatches: 0,
  totalLikes: 0,
  distribution: {},
};

const memberPersonal = {
  inWatchlist: false,
  favorite: false,
  rating: null,
  watched: false,
  logCount: 0,
};

describe('Details S5', () => {
  let component: Details;
  let fixture: ComponentFixture<Details>;
  let http: HttpTestingController;
  let api: { detailsMovie: ReturnType<typeof vi.fn>; detailsTv: ReturnType<typeof vi.fn> };

  afterEach(() => {
    http?.verify();
    localStorage.clear();
  });

  async function setup(options: { signedIn?: boolean; details?: MediaDetailsDto } = {}): Promise<void> {
    if (options.signedIn) signIn();
    const details = options.details ?? (options.signedIn
      ? { ...fakeDetails, personal: { ...memberPersonal } }
      : fakeDetails);
    api = {
      detailsMovie: vi.fn(() => of(details)),
      detailsTv: vi.fn(() => of(details)),
    };

    await TestBed.configureTestingModule({
      imports: [Details],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: { get: () => '1' },
              queryParamMap: convertToParamMap({}),
            },
          },
        },
        { provide: KinoApiService, useValue: api },
      ],
    }).compileComponents();

    http = TestBed.inject(HttpTestingController);
    const router = TestBed.inject(Router);
    Object.defineProperty(router, 'url', { configurable: true, value: '/movies/details/1' });
    fixture = TestBed.createComponent(Details);
    component = fixture.componentInstance;
    fixture.detectChanges();

    http.expectOne(`${environment.apiUrl}/ratings/MOVIE/1/summary`).flush(emptySummary);
    http.expectOne(request => request.url === `${environment.apiUrl}/reviews` && request.method === 'GET')
      .flush(reviewPage);
    flushBatchRequests();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function flushBatchRequests(): void {
    const requests = http.match(request =>
      request.url === `${environment.apiUrl}/personal/batch` && request.method === 'POST');
    for (const request of requests) {
      request.flush({
        items: request.request.body.targets.map((target: unknown) => ({
          target,
          personal: { ...memberPersonal },
          watchlistItemId: null,
          favoriteItemId: null,
          ratingId: null,
        })),
      });
    }
  }

  function signIn(): void {
    const payload = btoa(JSON.stringify({ sub: '7', exp: Math.floor(Date.now() / 1000) + 3600 }));
    TokenStorage.save(`h.${payload}.s`, 'r', {
      id: 7, email: 'a@b.c', displayName: 'Riste', role: 'USER', createdAt: '2026-01-01T00:00:00Z',
    });
  }

  it('loads public movie details, linked credits, metadata and recommendations', async () => {
    await setup();
    const element = fixture.nativeElement as HTMLElement;

    expect(api.detailsMovie).toHaveBeenCalledWith(1);
    expect(element.textContent).toContain('Test Movie');
    expect(element.querySelector('.credit-link')?.getAttribute('href')).toBe('/person/10');
    expect(element.querySelector('.imdb-link')?.getAttribute('href')).toBe('https://www.imdb.com/title/tt0000001');
    expect(element.querySelector('.tmdb-link')?.getAttribute('href')).toBe('https://www.themoviedb.org/movie/1');
    expect(fixture.debugElement.query(By.css('app-media-carousel'))).toBeTruthy();
  });

  it('preserves keywords inside the Genres tab and shows reviews', async () => {
    await setup();
    const genresTab = fixture.nativeElement.querySelector('[data-tab="genres"][role="tab"]') as HTMLButtonElement;
    genresTab.click();
    fixture.detectChanges();

    expect(fixture.debugElement.query(By.css('.keyword-chip')).nativeElement.textContent).toContain('test-keyword');
    expect(fixture.debugElement.query(By.css('app-review-section'))).toBeTruthy();
  });

  it('shows public histogram/reviews and only the right-panel auth CTAs for guests', async () => {
    await setup();
    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelector('app-ratings-histogram')).not.toBeNull();
    expect(element.querySelector('app-review-section')).not.toBeNull();
    expect(element.querySelector('.guest-panel')?.textContent).toContain('Sign in to log, rate or review');
    expect(element.querySelector('.guest-panel a[href^="/login"]')?.getAttribute('href')).toContain('returnUrl=');
    expect(element.querySelector('.guest-review-cta')).toBeNull();
    expect(element.querySelector('app-watched-button')).toBeNull();
    expect(element.querySelector('app-favorite-button')).toBeNull();
    expect(element.querySelector('app-watchlist-button')).toBeNull();
    expect(element.querySelector('app-star-rating')).toBeNull();
  });

  it('clears a stale local session when details return anonymous personal state', async () => {
    await setup({ signedIn: true, details: { ...fakeDetails, personal: null } });

    expect(TokenStorage.accessToken).toBeNull();
    expect((fixture.nativeElement as HTMLElement).querySelector('.guest-panel')).not.toBeNull();
    expect((fixture.nativeElement as HTMLElement).querySelector('.action-column app-watchlist-button')).toBeNull();
  });

  it('accepts specials season zero but rejects invalid episode numbers in recent links', async () => {
    await setup();
    const route = (component as unknown as { route: { snapshot: { queryParamMap: unknown } } }).route;

    route.snapshot.queryParamMap = convertToParamMap({ seasonNumber: '0', episodeNumber: '0' });
    expect(component.initialSeasonNumber).toBe(0);
    expect(component.initialEpisodeNumber).toBeNull();

    route.snapshot.queryParamMap = convertToParamMap({ seasonNumber: '2', episodeNumber: '3' });
    expect(component.initialSeasonNumber).toBe(2);
    expect(component.initialEpisodeNumber).toBe(3);
  });

  it('keeps hydrated save, favorite, rating and review controls for members', async () => {
    await setup({ signedIn: true });
    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelector('.action-column app-watchlist-button')).not.toBeNull();
    expect(element.querySelector('.action-column app-favorite-button')).not.toBeNull();
    expect(element.querySelector('.action-column app-star-rating')).not.toBeNull();
    expect(element.querySelector('.guest-panel')).toBeNull();
    expect(element.querySelector('.write-btn')).not.toBeNull();
  });

  it('refreshes the histogram after a member submits a rating', async () => {
    await setup({ signedIn: true });
    const rate = (fixture.nativeElement as HTMLElement)
      .querySelector('.action-column button[aria-label="Rate 4 stars"]') as HTMLButtonElement;
    expect(rate.disabled).toBe(false);
    rate.click();

    http.expectOne(`${environment.apiUrl}/ratings`).flush({ id: 9, score: 8 });
    http.expectOne(`${environment.apiUrl}/watchlist/count`).flush({ count: 0 });
    http.expectOne(`${environment.apiUrl}/ratings/MOVIE/1/summary`).flush({
      averageStars: 4,
      totalRatings: 1,
      totalWatches: 0,
      totalLikes: 0,
      distribution: { '8': 1 },
    });
    fixture.detectChanges();

    const histogram = (fixture.nativeElement as HTMLElement).querySelector('app-ratings-histogram')?.textContent ?? '';
    expect(histogram).toContain('4.0');
    expect(histogram).toContain('1 rating');
  });
});
