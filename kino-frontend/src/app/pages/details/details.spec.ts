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
  mediaType: 'MOVIE' as const,
  title: 'Test Movie',
  tagline: null,
  overview: 'Overview',
  posterUrl: null,
  backdropUrl: null,
  rating: null,
  date: null,
  genres: [],
  runtimeMinutes: null,
  status: null,
  originalLanguage: null,
  creator: null,
  directors: [],
  cast: [],
  videos: [],
  keywords: [{ id: 1, name: 'test-keyword' }],
  recommendations: [
    { id: 2, mediaType: 'MOVIE' as const, title: 'Rec', posterUrl: '/p.jpg', rating: 7, date: '2024-01-01' }
  ],
  personal: null,
};

const reviewPage = {
  page: 1, totalPages: 1, totalResults: 0, items: [],
  summary: { count: 0, averageScore: null },
};

describe('Details', () => {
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
      ? { ...fakeDetails, personal: { inWatchlist: false, favorite: false, rating: null } }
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
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => '1' } } } },
        { provide: KinoApiService, useValue: api },
      ],
    }).compileComponents();

    http = TestBed.inject(HttpTestingController);
    const router = TestBed.inject(Router);
    Object.defineProperty(router, 'url', { configurable: true, value: '/movies/details/1' });
    fixture = TestBed.createComponent(Details);
    component = fixture.componentInstance;
    fixture.detectChanges();
    http.expectOne(request => request.url === `${environment.apiUrl}/reviews` && request.method === 'GET')
      .flush(reviewPage);
    fixture.detectChanges();
    await fixture.whenStable();
  }

  function signIn(): void {
    const payload = btoa(JSON.stringify({ sub: '7', exp: Math.floor(Date.now() / 1000) + 3600 }));
    TokenStorage.save(`h.${payload}.s`, 'r', {
      id: 7, email: 'a@b.c', displayName: 'Riste', role: 'USER', createdAt: '2026-01-01T00:00:00Z',
    });
  }

  it('loads and renders public movie details', async () => {
    await setup();

    expect(component).toBeTruthy();
    expect(api.detailsMovie).toHaveBeenCalledWith(1);
    expect(fixture.nativeElement.textContent).toContain('Test Movie');
  });

  it('renders keywords and recommendations when present', async () => {
    await setup();

    const chip = fixture.debugElement.query(By.css('.keyword-chip'));
    expect(chip.nativeElement.textContent).toContain('test-keyword');
    expect(fixture.debugElement.query(By.css('app-media-carousel'))).toBeTruthy();
  });

  it('shows reviews even when the title has no keywords', async () => {
    await setup({ details: { ...fakeDetails, keywords: [] } });

    expect(fixture.debugElement.query(By.css('app-review-section'))).toBeTruthy();
  });

  it('hides member controls and shows return-url auth CTAs for guests', async () => {
    await setup();
    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelector('.actions app-watchlist-button')).toBeNull();
    expect(element.querySelector('.actions app-favorite-button')).toBeNull();
    expect(element.querySelector('.rate-row')).toBeNull();
    expect(element.querySelector('.guest-actions')?.textContent).toContain('Sign in to save, rate and review');
    expect(element.querySelector('.guest-actions a[href^="/login"]')?.getAttribute('href')).toContain('returnUrl=');
    expect(element.querySelector('.guest-review-cta')).not.toBeNull();
  });

  it('clears a stale local session when details return anonymous personal state', async () => {
    await setup({ signedIn: true, details: { ...fakeDetails, personal: null } });

    expect(TokenStorage.accessToken).toBeNull();
    expect((fixture.nativeElement as HTMLElement).querySelector('.guest-actions')).not.toBeNull();
    expect((fixture.nativeElement as HTMLElement).querySelector('.actions app-watchlist-button')).toBeNull();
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

  it('keeps save, favorite, rating and review controls for members', async () => {
    await setup({ signedIn: true });
    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelector('.actions app-watchlist-button')).not.toBeNull();
    expect(element.querySelector('.actions app-favorite-button')).not.toBeNull();
    expect(element.querySelector('.rate-row app-star-rating')).not.toBeNull();
    expect(element.querySelector('.guest-actions')).toBeNull();
    expect(element.querySelector('.write-btn')).not.toBeNull();
  });
});
