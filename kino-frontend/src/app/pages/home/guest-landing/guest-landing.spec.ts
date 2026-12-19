import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { By } from '@angular/platform-browser';
import { Subject, of, throwError } from 'rxjs';
import { GuestLandingComponent } from './guest-landing';
import { KinoApiService } from '../../../kino-api.service';
import { HomeLandingDto } from '../../../core/models/home.models';
import { MediaCardDto } from '../../../core/models/media-card.dto';

const cards: MediaCardDto[] = Array.from({ length: 6 }, (_, index) => ({
  id: index + 1,
  mediaType: index % 2 === 0 ? 'MOVIE' : 'TV',
  title: `Popular ${index + 1}`,
  posterUrl: null,
  rating: 7.5,
  date: '2026-01-01',
}));

const landing: HomeLandingDto = {
  hero: {
    id: 99,
    mediaType: 'MOVIE',
    title: 'Featured Movie',
    releaseYear: 2026,
    backdropUrl: 'https://image.tmdb.org/t/p/w500/backdrop.jpg',
    tagline: 'A featured tagline',
    directors: ['Director One', 'Director Two'],
  },
  popular: cards,
};

describe('GuestLandingComponent', () => {
  let fixture: ComponentFixture<GuestLandingComponent>;
  let api: { homeLanding: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    api = { homeLanding: vi.fn(() => of(landing)) };
    await TestBed.configureTestingModule({
      imports: [GuestLandingComponent],
      providers: [provideRouter([]), { provide: KinoApiService, useValue: api }],
    }).compileComponents();
  });

  function create(): void {
    fixture = TestBed.createComponent(GuestLandingComponent);
    fixture.detectChanges();
  }

  it('renders the cinematic hero, CTAs, six posters and five feature cards', () => {
    create();
    const element = fixture.nativeElement as HTMLElement;

    const hero = element.querySelector<HTMLElement>('.guest-hero')!;
    expect(hero.style.getPropertyValue('--hero-backdrop')).toContain('https://image.tmdb.org/t/p/w1280/backdrop.jpg');
    expect(element.querySelector('.guest-hero img')).toBeNull();
    expect(element.textContent).toContain('Featured: Featured Movie (2026)');
    expect(element.textContent).toContain('Directed by Director One, Director Two');
    expect(element.textContent).toContain('A featured tagline');
    expect(element.querySelector('a[href="/register"]')?.textContent).toContain('Get Started — Create Account');
    expect(element.querySelector('a[href="/login"]')?.textContent).toContain('Sign In');
    expect(element.querySelectorAll('app-media-card')).toHaveLength(6);
    expect(element.querySelectorAll('.feature-card')).toHaveLength(5);
    expect(element.querySelectorAll('.rating-pill')).toHaveLength(0);
    expect(element.querySelector('.hero-credit')?.getAttribute('href')).toBe('/movies/details/99');
  });

  it('keeps the landing usable without a backdrop or popular titles', () => {
    api.homeLanding.mockReturnValue(of({
      hero: { ...landing.hero!, backdropUrl: null },
      popular: [],
    }));
    create();
    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelector('.guest-hero > img')).toBeNull();
    expect(element.querySelector('#guest-heading')).not.toBeNull();
    expect(element.textContent).toContain('No popular titles are available right now.');
  });

  it('renders meaningful hero and feature content while popular titles are still loading', () => {
    const pending = new Subject<HomeLandingDto>();
    api.homeLanding.mockReturnValue(pending.asObservable());
    create();
    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelector('#guest-heading')?.textContent).toContain('Track films & shows');
    expect(element.querySelector('a[href="/register"]')).not.toBeNull();
    expect(element.querySelectorAll('.feature-card')).toHaveLength(5);
    expect(element.querySelectorAll('app-skeleton-loader')).not.toHaveLength(0);
  });

  it('shows an error and retries loading', () => {
    api.homeLanding.mockReturnValueOnce(throwError(() => new Error('offline')));
    create();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain("We couldn't load Kino");

    api.homeLanding.mockReturnValue(of(landing));
    fixture.debugElement.query(By.css('app-empty-state')).triggerEventHandler('action', undefined);
    fixture.detectChanges();

    expect(api.homeLanding).toHaveBeenCalledTimes(2);
    expect((fixture.nativeElement as HTMLElement).querySelector('.guest-hero')).not.toBeNull();
  });
});
