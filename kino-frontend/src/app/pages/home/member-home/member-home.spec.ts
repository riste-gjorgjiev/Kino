import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { By } from '@angular/platform-browser';
import { of, throwError } from 'rxjs';
import { MemberHomeComponent } from './member-home';
import { KinoApiService } from '../../../kino-api.service';
import { UserDto } from '../../../core/models/auth.models';
import { HomeActivityDto } from '../../../core/models/home.models';
import { MediaCardDto } from '../../../core/models/media-card.dto';
import { MediaCarouselComponent } from '../../../shared/media-carousel/media-carousel.component';

const user: UserDto = {
  id: 1,
  email: 'a@b.c',
  displayName: 'Riste',
  role: 'USER',
  createdAt: '2026-01-01T00:00:00Z',
};

const cards: MediaCardDto[] = Array.from({ length: 7 }, (_, index) => ({
  id: index + 1,
  mediaType: 'MOVIE',
  title: `Movie ${index + 1}`,
  posterUrl: null,
  rating: 8,
  date: '2026-01-01',
}));

const activity: HomeActivityDto[] = [
  {
    itemType: 'MOVIE', mediaType: 'MOVIE', tmdbId: 1, detailId: 1,
    title: 'Rated Movie', subtitle: null, posterUrl: null, releaseDate: '2024-01-01',
    activityType: 'RATING', activityAt: '2026-12-18T10:00:00Z', score: 9,
    seasonNumber: null, episodeNumber: null,
  },
  {
    itemType: 'EPISODE', mediaType: 'TV', tmdbId: 2, detailId: 99,
    title: 'Show — Pilot', subtitle: 'S01E01', posterUrl: null, releaseDate: '2025-01-01',
    activityType: 'REVIEW', activityAt: '2026-12-17T10:00:00Z', score: null,
    seasonNumber: 1, episodeNumber: 1,
  },
];

const page = (items: MediaCardDto[]) => ({
  page: 1,
  totalPages: 1,
  totalResults: items.length,
  items,
});

describe('MemberHomeComponent', () => {
  let fixture: ComponentFixture<MemberHomeComponent>;
  let component: MemberHomeComponent;
  let api: Record<'trendingMovies' | 'trendingTv' | 'homeActivity', ReturnType<typeof vi.fn>>;

  beforeEach(async () => {
    api = {
      trendingMovies: vi.fn(() => of(page(cards))),
      trendingTv: vi.fn(() => of(page(cards))),
      homeActivity: vi.fn(() => of(activity)),
    };
    await TestBed.configureTestingModule({
      imports: [MemberHomeComponent],
      providers: [provideRouter([]), { provide: KinoApiService, useValue: api }],
    }).compileComponents();
  });

  function create(): void {
    fixture = TestBed.createComponent(MemberHomeComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('user', user);
    fixture.detectChanges();
  }

  it('renders the welcome, Phase 4 slots, six-item trending rows and activity', () => {
    create();
    const element = fixture.nativeElement as HTMLElement;
    const carousels = fixture.debugElement.queryAll(By.css('app-media-carousel'));

    expect(element.textContent).toContain('Welcome back, Riste.');
    expect(element.querySelectorAll('[data-phase4-hook]')).toHaveLength(2);
    expect(element.querySelectorAll('[data-phase4-hook] a')).toHaveLength(0);
    expect(carousels).toHaveLength(2);
    expect((carousels[0].componentInstance as MediaCarouselComponent).items).toHaveLength(6);
    expect((carousels[1].componentInstance as MediaCarouselComponent).items).toHaveLength(6);
    expect(element.querySelectorAll('.activity-card')).toHaveLength(2);
    expect(element.textContent).toContain('Rated');
    expect(element.textContent).toContain('Reviewed');
    expect(element.textContent).toContain('4.5 ★');
    expect(element.querySelectorAll('.rating-pill')).toHaveLength(0);
  });

  it('links episode activity to the parent show', () => {
    create();

    expect(component.activityLink(activity[1])).toEqual(['/tv/details', 99]);
  });

  it('shows a browse prompt instead of an empty activity carousel', () => {
    api.homeActivity.mockReturnValue(of([]));
    create();
    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelectorAll('.activity-card')).toHaveLength(0);
    expect(element.textContent).toContain('Rate or review a title and it will appear here.');
    expect(element.querySelector('a[href="/films"]')?.textContent).toContain('Browse Films');
  });

  it('keeps trending visible when activity fails', () => {
    api.homeActivity.mockReturnValue(throwError(() => new Error('offline')));
    create();
    const element = fixture.nativeElement as HTMLElement;

    expect(element.textContent).toContain('Failed to load your recent activity.');
    expect(fixture.debugElement.queryAll(By.css('app-media-carousel'))).toHaveLength(2);
  });

  it('keeps activity visible when trending fails and retries independently', () => {
    api.trendingMovies.mockReturnValue(throwError(() => new Error('offline')));
    create();
    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelectorAll('.activity-card')).toHaveLength(2);
    expect(element.textContent).toContain("We couldn't load this week's titles");

    api.trendingMovies.mockReturnValue(of(page(cards)));
    fixture.debugElement.query(By.css('app-empty-state')).triggerEventHandler('action', undefined);
    fixture.detectChanges();
    expect(fixture.debugElement.queryAll(By.css('app-media-carousel'))).toHaveLength(2);
  });
});
