import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { Reviews } from './reviews';
import { KinoApiService } from '../../kino-api.service';
import { RecentReviewDto } from '../../core/models/browse.models';

const review: RecentReviewDto = {
  id: 1,
  itemType: 'MOVIE',
  mediaType: 'MOVIE',
  tmdbId: 550,
  detailId: 550,
  title: 'Fight Club',
  subtitle: null,
  posterUrl: null,
  releaseDate: '1999-10-15',
  authorDisplayName: 'Riste',
  score: 9,
  createdAt: '2026-12-19T10:00:00Z',
  seasonNumber: null,
  episodeNumber: null,
};

describe('Reviews', () => {
  let fixture: ComponentFixture<Reviews>;
  let api: { recentReviews: ReturnType<typeof vi.fn> };

  async function setup(): Promise<void> {
    api = { recentReviews: vi.fn(() => of([review])) };
    await TestBed.configureTestingModule({
      imports: [Reviews],
      providers: [provideRouter([]), { provide: KinoApiService, useValue: api }],
    }).compileComponents();

    fixture = TestBed.createComponent(Reviews);
    fixture.detectChanges();
  }

  it('renders public review cards with author and score', async () => {
    await setup();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';

    expect(text).toContain('Reviews');
    expect(text).toContain('Fight Club');
    expect(text).toContain('by Riste');
    expect(text).toContain('4.5 ★');
    expect(fixture.nativeElement.querySelector('a[href="/movies/details/550"]')).not.toBeNull();
  });

  it('shows a retry state when the feed fails', async () => {
    api = { recentReviews: vi.fn(() => throwError(() => new Error('offline'))) };
    await TestBed.configureTestingModule({
      imports: [Reviews],
      providers: [provideRouter([]), { provide: KinoApiService, useValue: api }],
    }).compileComponents();
    fixture = TestBed.createComponent(Reviews);
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Unable to load reviews');
  });

  it('formats episode links with season and episode query params', async () => {
    await setup();
    const component = fixture.componentInstance;
    const episode = { ...review, itemType: 'EPISODE' as const, mediaType: 'TV' as const, detailId: 99, seasonNumber: 2, episodeNumber: 3 };

    expect(component.link(episode)).toEqual(['/tv/details', 99]);
    expect(component.queryParams(episode)).toEqual({ seasonNumber: 2, episodeNumber: 3 });
    expect(component.episodeCode(episode)).toBe('S2 E3');
  });
});
