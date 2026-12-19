import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';
import { SeasonEpisodeGuideComponent } from './season-episode-guide.component';
import { KinoApiService } from '../../kino-api.service';
import { SeasonDto } from '../../core/models/season-dto';
import { SeasonDetailsDto } from '../../core/models/season-details-dto';
import { TokenStorage } from '../../core/auth/token-storage';

const seasons: SeasonDto[] = [
  { id: 10, seasonNumber: 0, name: 'Specials', overview: null, posterUrl: null, airDate: null, episodeCount: 1 },
  { id: 11, seasonNumber: 1, name: 'Season 1', overview: 'First season', posterUrl: '/s1.jpg', airDate: '2024-01-01', episodeCount: 2 },
  { id: 12, seasonNumber: 2, name: 'Season 2', overview: null, posterUrl: '/s2.jpg', airDate: '2025-01-01', episodeCount: 2 }
];

function seasonDetails(seasonNumber: number): SeasonDetailsDto {
  return {
    id: 10 + seasonNumber,
    seasonNumber,
    name: `Season ${seasonNumber}`,
    overview: seasonNumber === 1 ? 'First season' : null,
    posterUrl: `/s${seasonNumber}.jpg`,
    airDate: '2024-01-01',
    episodeCount: 2,
    episodes: [
      {
        id: 101,
        seasonNumber,
        episodeNumber: 1,
        name: `Season ${seasonNumber} Pilot`,
        overview: 'Pilot overview',
        stillUrl: '/pilot.jpg',
        airDate: '2024-01-01',
        runtimeMinutes: 45,
        rating: 8.25,
        voteCount: 10
      }
    ]
  };
}

describe('SeasonEpisodeGuideComponent', () => {
  let component: SeasonEpisodeGuideComponent;
  let fixture: ComponentFixture<SeasonEpisodeGuideComponent>;
  let api: {
    tvSeasons: ReturnType<typeof vi.fn>;
    tvSeasonDetails: ReturnType<typeof vi.fn>;
  };

  async function setup(
    seasonsResponse: Observable<SeasonDto[]> = of(seasons),
    detailsResponse: (seasonNumber: number) => Observable<SeasonDetailsDto> = seasonNumber =>
      of(seasonDetails(seasonNumber))
  ): Promise<void> {
    api = {
      tvSeasons: vi.fn(() => seasonsResponse),
      tvSeasonDetails: vi.fn((_id: number, seasonNumber: number) => detailsResponse(seasonNumber))
    };

    await TestBed.configureTestingModule({
      imports: [SeasonEpisodeGuideComponent],
      providers: [{ provide: KinoApiService, useValue: api }]
    }).compileComponents();

    fixture = TestBed.createComponent(SeasonEpisodeGuideComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('tvId', 1399);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  afterEach(() => localStorage.clear());

  it('should load seasons and select the first non-special season', async () => {
    await setup();

    expect(api.tvSeasons).toHaveBeenCalledWith(1399);
    expect(component.selectedSeasonNumber).toBe(1);
    expect(api.tvSeasonDetails).toHaveBeenCalledWith(1399, 1);

    const options = fixture.nativeElement.querySelectorAll('#season-select option');
    expect(options.length).toBe(3);
    expect(options[1].textContent).toContain('Season 1');
  });

  it('should render the selected season episodes', async () => {
    await setup();

    const episodes = fixture.nativeElement.querySelectorAll('.episode');
    expect(episodes.length).toBe(1);
    expect(episodes[0].textContent).toContain('S01E01');
    expect(episodes[0].textContent).toContain('Season 1 Pilot');
    expect(episodes[0].textContent).toContain('45 min');
    expect(episodes[0].textContent).toContain('8.3');
  });

  it('should hide episode write controls from guests', async () => {
    await setup();

    expect(fixture.nativeElement.querySelector('.episode-actions')).toBeNull();
    expect(fixture.nativeElement.querySelector('.episode').textContent).toContain('Pilot overview');
  });

  it('should show episode write controls to members', async () => {
    const payload = btoa(JSON.stringify({ sub: '7', exp: Math.floor(Date.now() / 1000) + 3600 }));
    TokenStorage.save(`h.${payload}.s`, 'r', {
      id: 7, email: 'a@b.c', displayName: 'Riste', role: 'USER', createdAt: '2026-01-01T00:00:00Z',
    });
    await setup();

    expect(fixture.nativeElement.querySelector('.episode-actions app-watchlist-button')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.episode-actions app-favorite-button')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.episode-actions app-star-rating')).not.toBeNull();
  });

  it('should load another season when the selector changes', async () => {
    await setup();

    const select = fixture.nativeElement.querySelector('#season-select') as HTMLSelectElement;
    select.value = '2';
    select.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(api.tvSeasonDetails).toHaveBeenCalledWith(1399, 2);
    expect(component.selectedSeasonNumber).toBe(2);
    expect(fixture.nativeElement.querySelector('.episode').textContent).toContain('Season 2 Pilot');
  });

  it('selects and highlights a deep-linked episode even when its season number is null', async () => {
    await setup();
    api.tvSeasonDetails.mockImplementation((_id: number, seasonNumber: number) => {
      const details = seasonDetails(seasonNumber);
      return of({
        ...details,
        episodes: details.episodes.map(episode => ({ ...episode, seasonNumber: null })),
      });
    });
    fixture.componentRef.setInput('initialSeasonNumber', 2);
    fixture.componentRef.setInput('initialEpisodeNumber', 1);

    component.loadSeasons();
    await fixture.whenStable();
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();

    expect(component.selectedSeasonNumber).toBe(2);
    const target = fixture.nativeElement.querySelector('#episode-2-1');
    expect(target.classList.contains('episode-target')).toBe(true);
    expect(target.getAttribute('aria-current')).toBe('true');
  });

  it('should show an error state with retry when seasons fail to load', async () => {
    await setup(throwError(() => new Error('nope')));

    const error = fixture.nativeElement.querySelector('.state.error');
    expect(error).toBeTruthy();
    expect(error.textContent).toContain('Failed to load seasons.');
    expect(error.querySelector('.retry-btn')).toBeTruthy();
  });

  it('should show an empty state when there are no seasons', async () => {
    await setup(of([]));

    const state = fixture.nativeElement.querySelector('.state');
    expect(state.textContent).toContain('No seasons available.');
  });
});
