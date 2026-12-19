import {
  Component,
  DestroyRef,
  ElementRef,
  EventEmitter,
  HostListener,
  Input,
  OnChanges,
  Output,
  SimpleChanges,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { KinoApiService } from '../../kino-api.service';
import {
  BrowseFilterPatch,
  BrowseMedia,
  BrowseSort,
  BrowseState,
  GenreDto,
  PopularWindow,
  hasActiveBrowseFilters,
} from '../../core/models/browse.models';

type FilterPanel = 'date' | 'rating' | 'popular' | 'genre';
type FilterKey = keyof BrowseFilterPatch;

interface FilterChip {
  key: FilterKey;
  label: string;
}

const SORT_LABELS: Record<BrowseSort, string> = {
  'popularity.desc': 'Most popular',
  'vote_average.desc': 'Highest Rated',
  'vote_average.asc': 'Lowest Rated',
  'primary_release_date.desc': 'Newest first',
  'primary_release_date.asc': 'Oldest first',
  'title.asc': 'Title A–Z',
  'title.desc': 'Title Z–A',
};

const WINDOW_LABELS: Record<PopularWindow, string> = {
  week: 'This week',
  month: 'This month',
  year: 'This year',
  all_time: 'All time',
};

@Component({
  selector: 'app-browse-filter-bar',
  templateUrl: './browse-filter-bar.component.html',
  styleUrl: './browse-filter-bar.component.css',
})
export class BrowseFilterBarComponent implements OnChanges {
  @Input({ required: true }) state!: BrowseState;
  @Input({ required: true }) media!: BrowseMedia;
  @Input() filtered = false;
  @Input() inputId = 'browse-filter';

  @Output() readonly filterChange = new EventEmitter<BrowseFilterPatch>();
  @Output() readonly clearFilters = new EventEmitter<void>();
  @Output() readonly genresChange = new EventEmitter<GenreDto[]>();

  readonly openPanel = signal<FilterPanel | null>(null);
  readonly decades = [2020, 2010, 2000, 1990, 1980, 1970, 1960, 1950];
  readonly popularWindows: PopularWindow[] = ['week', 'month', 'year', 'all_time'];
  readonly windowLabels = WINDOW_LABELS;
  genres: GenreDto[] = [];
  genreLoading = false;
  genreError = '';
  validationError = '';

  private readonly api = inject(KinoApiService);
  private readonly elementRef = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly destroyRef = inject(DestroyRef);
  private genreRequest = 0;

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['media']) this.loadGenres();
  }

  get hasActiveFilters(): boolean {
    return hasActiveBrowseFilters(this.state);
  }

  get ratingOptions(): number[] {
    const values = Array.from({ length: 11 }, (_, index) => index);
    if (this.state.minRating !== null && !values.includes(this.state.minRating)) {
      values.push(this.state.minRating);
    }
    return values.sort((a, b) => a - b);
  }

  get chips(): FilterChip[] {
    const chips: FilterChip[] = [];
    const state = this.state;
    if (state.year !== null) chips.push({ key: 'year', label: String(state.year) });
    if (state.decade !== null) chips.push({ key: 'decade', label: `${state.decade}s` });
    if (state.yearFrom !== null) chips.push({ key: 'yearFrom', label: `From ${state.yearFrom}` });
    if (state.yearTo !== null) chips.push({ key: 'yearTo', label: `Until ${state.yearTo}` });
    if (state.genreId !== null) {
      const genre = this.genres.find(item => item.id === state.genreId);
      chips.push({ key: 'genreId', label: genre?.name ?? `Genre ${state.genreId}` });
    }
    if (state.minRating !== null) chips.push({ key: 'minRating', label: `TMDB ${state.minRating}+` });
    if (state.sortBy !== null) chips.push({ key: 'sortBy', label: SORT_LABELS[state.sortBy] });
    if (state.popularWindow !== null) {
      chips.push({ key: 'popularWindow', label: WINDOW_LABELS[state.popularWindow] });
    }
    if (state.category !== null) {
      chips.push({
        key: 'category',
        label: state.category === 'upcoming' ? 'Upcoming' : 'On the air',
      });
    }
    return chips;
  }

  get dateLabel(): string {
    if (this.state.year !== null) return String(this.state.year);
    if (this.state.decade !== null) return `${this.state.decade}s`;
    return '';
  }

  get ratingLabel(): string {
    if (this.state.minRating !== null) return `TMDB ${this.state.minRating}+`;
    if (this.state.sortBy === 'vote_average.desc') return 'Highest Rated';
    return '';
  }

  get popularLabel(): string {
    return this.state.popularWindow === null ? '' : WINDOW_LABELS[this.state.popularWindow];
  }

  get genreLabel(): string {
    if (this.state.genreId === null) return '';
    return this.genres.find(item => item.id === this.state.genreId)?.name ?? `Genre ${this.state.genreId}`;
  }

  panelId(panel: FilterPanel): string {
    return `${this.inputId}-${panel}-panel`;
  }

  triggerId(panel: FilterPanel): string {
    return `${this.inputId}-${panel}-trigger`;
  }

  toggle(panel: FilterPanel): void {
    this.validationError = '';
    this.openPanel.update(current => current === panel ? null : panel);
  }

  closePanels(restoreFocus = false): void {
    const open = this.openPanel();
    this.openPanel.set(null);
    if (restoreFocus && open) {
      this.elementRef.nativeElement.querySelector<HTMLButtonElement>(`#${this.triggerId(open)}`)?.focus();
    }
  }

  setYear(raw: string): void {
    const value = raw.trim();
    if (!value) {
      if (this.state.year !== null) this.emit({ year: null });
      return;
    }
    if (!/^\d{4}$/.test(value) || Number(value) < 1000) {
      this.validationError = 'Enter a four-digit year.';
      return;
    }
    this.validationError = '';
    this.emit({ year: Number(value), decade: null, yearFrom: null, yearTo: null, category: null });
  }

  onYearKeydown(event: KeyboardEvent, raw: string): void {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    this.setYear(raw);
  }

  setDecade(decade: number): void {
    this.emit({ decade, year: null, yearFrom: null, yearTo: null, category: null });
  }

  clearDate(): void {
    this.emit({ year: null, decade: null, yearFrom: null, yearTo: null, category: null });
  }

  setMinRating(raw: string): void {
    if (!raw) {
      this.emit({ minRating: null });
      return;
    }
    const minRating = Number(raw);
    if (!Number.isFinite(minRating) || minRating < 0 || minRating > 10) {
      this.validationError = 'Minimum TMDB rating must be between 0 and 10.';
      return;
    }
    const patch: BrowseFilterPatch = { minRating };
    if (this.state.sortBy === 'vote_average.desc') patch.sortBy = null;
    this.emit(patch);
  }

  highestRated(): void {
    this.emit({ sortBy: 'vote_average.desc', minRating: null });
  }

  clearRating(): void {
    const patch: BrowseFilterPatch = { minRating: null };
    if (this.state.sortBy === 'vote_average.desc') patch.sortBy = null;
    this.emit(patch);
  }

  setPopularWindow(value: PopularWindow | ''): void {
    this.emit({ popularWindow: value || null });
  }

  setGenre(genreId: number | null): void {
    this.emit({ genreId });
  }

  removeChip(key: FilterKey): void {
    this.emit({ [key]: null } as BrowseFilterPatch);
  }

  clear(): void {
    this.closePanels();
    this.clearFilters.emit();
  }

  loadGenres(): void {
    const request = ++this.genreRequest;
    this.genreLoading = true;
    this.genreError = '';
    const source = this.media === 'movies' ? this.api.movieGenres() : this.api.tvGenres();
    source.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: genres => {
        if (request !== this.genreRequest) return;
        this.genres = genres;
        this.genreLoading = false;
        this.genresChange.emit(genres);
      },
      error: () => {
        if (request !== this.genreRequest) return;
        this.genres = [];
        this.genreLoading = false;
        this.genreError = 'Genres could not be loaded. The catalog is still available.';
        this.genresChange.emit([]);
      },
    });
  }

  private emit(patch: BrowseFilterPatch): void {
    this.validationError = '';
    this.closePanels();
    this.filterChange.emit(patch);
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: Event): void {
    if (!this.elementRef.nativeElement.contains(event.target as Node)) this.closePanels();
  }

  @HostListener('document:keydown.escape', ['$event'])
  onEscape(event: Event): void {
    if (!this.openPanel()) return;
    event.preventDefault();
    this.closePanels(true);
  }
}
