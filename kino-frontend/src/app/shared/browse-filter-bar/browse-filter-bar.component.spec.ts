import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { BrowseFilterBarComponent } from './browse-filter-bar.component';
import { KinoApiService } from '../../kino-api.service';
import {
  BrowseFilterPatch,
  BrowseMedia,
  BrowseState,
  DEFAULT_BROWSE_STATE,
  GenreDto,
} from '../../core/models/browse.models';

const genres: GenreDto[] = [
  { id: 878, name: 'Science Fiction' },
  { id: 28, name: 'Action' },
];

function browseState(patch: Partial<BrowseState> = {}): BrowseState {
  return { ...DEFAULT_BROWSE_STATE, ...patch };
}

describe('BrowseFilterBarComponent', () => {
  let fixture: ComponentFixture<BrowseFilterBarComponent>;
  let component: BrowseFilterBarComponent;
  let api: Record<'movieGenres' | 'tvGenres', ReturnType<typeof vi.fn>>;
  let patches: BrowseFilterPatch[];
  let genreEvents: GenreDto[][];
  let clearCount: number;

  function detectChanges(): void {
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
  }

  async function setup(options: {
    state?: BrowseState;
    media?: BrowseMedia;
    filtered?: boolean;
  } = {}): Promise<void> {
    api = {
      movieGenres: vi.fn(() => of(genres)),
      tvGenres: vi.fn(() => of(genres)),
    };
    await TestBed.configureTestingModule({
      imports: [BrowseFilterBarComponent],
      providers: [{ provide: KinoApiService, useValue: api }],
    }).compileComponents();

    fixture = TestBed.createComponent(BrowseFilterBarComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('state', options.state ?? browseState());
    fixture.componentRef.setInput('media', options.media ?? 'movies');
    fixture.componentRef.setInput('filtered', options.filtered ?? false);
    fixture.componentRef.setInput('inputId', 'film-filters');
    patches = [];
    genreEvents = [];
    clearCount = 0;
    component.filterChange.subscribe(patch => patches.push(patch));
    component.genresChange.subscribe(items => genreEvents.push(items));
    component.clearFilters.subscribe(() => clearCount++);
    detectChanges();
    await fixture.whenStable();
    detectChanges();
  }

  it('loads film genres and exposes them in an accessible panel', async () => {
    await setup();

    expect(api.movieGenres).toHaveBeenCalledTimes(1);
    expect(genreEvents).toEqual([genres]);
    const trigger = fixture.nativeElement.querySelector('#film-filters-genre-trigger') as HTMLButtonElement;
    trigger.click();
    detectChanges();

    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(fixture.nativeElement.querySelector('#film-filters-genre-panel').textContent).toContain('Science Fiction');
  });

  it('uses the TV genre endpoint for Shows', async () => {
    await setup({ media: 'tv' });

    expect(api.tvGenres).toHaveBeenCalledTimes(1);
    expect(api.movieGenres).not.toHaveBeenCalled();
  });

  it('keeps genre errors independent and retries successfully', async () => {
    await setup();
    api.movieGenres.mockReturnValueOnce(throwError(() => new Error('offline')));
    component.loadGenres();
    detectChanges();
    component.toggle('genre');
    detectChanges();

    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain('Genres could not be loaded');

    component.loadGenres();
    detectChanges();
    expect(component.genreError).toBe('');
    expect(fixture.nativeElement.textContent).toContain('Science Fiction');
  });

  it('supports aria-expanded, Escape with focus restoration, and click-outside', async () => {
    await setup();
    const trigger = fixture.nativeElement.querySelector('#film-filters-date-trigger') as HTMLButtonElement;
    trigger.focus();
    trigger.click();
    detectChanges();
    expect(trigger.getAttribute('aria-expanded')).toBe('true');

    trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    detectChanges();
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(trigger);

    trigger.click();
    detectChanges();
    document.body.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    detectChanges();
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
  });

  it('setting year or decade clears the other and conflicting legacy dates', async () => {
    await setup({ state: browseState({ decade: 2020, yearFrom: 2000, yearTo: 2009 }) });

    component.setYear('2024');
    expect(patches[0]).toEqual({
      year: 2024,
      decade: null,
      yearFrom: null,
      yearTo: null,
      category: null,
    });

    component.setDecade(2010);
    expect(patches[1]).toEqual({
      decade: 2010,
      year: null,
      yearFrom: null,
      yearTo: null,
      category: null,
    });
  });

  it('clearDate clears legacy-only date chips together from the panel', async () => {
    await setup({
      state: browseState({ yearFrom: 2000, yearTo: 2009 }),
      filtered: true,
    });
    component.toggle('date');
    detectChanges();

    const panel = fixture.nativeElement.querySelector('#film-filters-date-panel') as HTMLElement;
    const clear = Array.from(panel.querySelectorAll('button'))
      .find(button => button.textContent?.trim() === 'Clear date filters') as HTMLButtonElement;
    expect(clear).toBeDefined();
    clear.click();

    expect(patches[0]).toEqual({
      year: null,
      decade: null,
      yearFrom: null,
      yearTo: null,
      category: null,
    });
  });

  it('clearDate also clears a legacy date-feed category', async () => {
    await setup({ state: browseState({ category: 'upcoming' }), filtered: true });

    component.clearDate();

    expect(patches[0]).toEqual({
      year: null,
      decade: null,
      yearFrom: null,
      yearTo: null,
      category: null,
    });
  });

  it('validates a typed year without emitting an invalid filter', async () => {
    await setup();

    component.setYear('20x4');

    expect(patches).toHaveLength(0);
    expect(component.validationError).toContain('four-digit year');
  });

  it('emits minimum TMDB rating and Highest Rated without confusing personal scores', async () => {
    await setup({ state: browseState({ sortBy: 'vote_average.desc' }) });

    component.setMinRating('8');
    expect(patches[0]).toEqual({ minRating: 8, sortBy: null });

    component.highestRated();
    expect(patches[1]).toEqual({ sortBy: 'vote_average.desc', minRating: null });
  });

  it('emits popular window and genre choices', async () => {
    await setup();

    component.setPopularWindow('all_time');
    component.setGenre(878);

    expect(patches).toEqual([{ popularWindow: 'all_time' }, { genreId: 878 }]);
  });

  it('shows Clear filters only for active state and emits removable named chips', async () => {
    await setup({
      state: browseState({ decade: 2020, genreId: 878, sortBy: 'vote_average.desc' }),
      filtered: true,
    });
    detectChanges();

    const clear = fixture.nativeElement.querySelector('.clear-filters') as HTMLButtonElement;
    expect(clear).not.toBeNull();
    clear.click();
    expect(clearCount).toBe(1);

    const chip = fixture.nativeElement.querySelector('[aria-label="Remove filter Science Fiction"]') as HTMLButtonElement;
    expect(chip).not.toBeNull();
    expect(fixture.nativeElement.textContent).toContain('2020s');
    expect(fixture.nativeElement.textContent).toContain('Highest Rated');
    chip.click();
    expect(patches[0]).toEqual({ genreId: null });
  });

  it('hides Clear filters and chips in the default state', async () => {
    await setup();

    expect(fixture.nativeElement.querySelector('.clear-filters')).toBeNull();
    expect(fixture.nativeElement.querySelector('.active-chips')).toBeNull();
  });
});
