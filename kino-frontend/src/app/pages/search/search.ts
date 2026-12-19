import { Component, DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NgClass } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, ParamMap, Router } from '@angular/router';
import { MediaCardDto } from '../../core/models/media-card.dto';
import { KinoApiService } from '../../kino-api.service';
import { DEFAULT_FILTER, FilterState } from '../../core/models/filter-state.model';
import { FilterControlsComponent } from '../../shared/filter-controls/filter-controls.component';
import { MediaCardComponent } from '../../shared/media-card/media-card.component';
import { SkeletonLoaderComponent } from '../../shared/components/skeleton-loader/skeleton-loader.component';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { PersonalTarget, personalTargetForCard } from '../../core/models/personal.models';
import { PersonalService } from '../../core/personal/personal.service';

type SearchTab = 'all' | 'movie' | 'tv';

@Component({
  selector: 'app-search',
  standalone: true,
  imports: [NgClass, FormsModule, FilterControlsComponent, MediaCardComponent, SkeletonLoaderComponent, EmptyStateComponent],
  templateUrl: './search.html',
  styleUrl: './search.css',
})
export class Search {
  q = '';
  tab: SearchTab = 'all';

  moviePage = 1;
  tvPage = 1;
  allPage = 1;
  movieTotalPages = 1;
  tvTotalPages = 1;
  allTotalPages = 1;

  movieItems: MediaCardDto[] = [];
  tvItems: MediaCardDto[] = [];
  allItems: MediaCardDto[] = [];

  loading = false;
  error = '';
  hasSearched = false;

  filter: FilterState = { ...DEFAULT_FILTER };

  private readonly destroyRef = inject(DestroyRef);
  private readonly personal = inject(PersonalService);
  private request = 0;
  private currentQueryParams: Record<string, string> = {};

  constructor(
    private readonly api: KinoApiService,
    private readonly route: ActivatedRoute,
    private readonly router: Router,
  ) {}

  ngOnInit(): void {
    this.route.queryParamMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(params => {
        this.currentQueryParams = Object.fromEntries(params.keys.map(key => [key, params.get(key) ?? '']));
        this.q = params.get('q') ?? '';
        this.tab = readTab(params.get('tab'));
        this.setCurrentPage(readPage(params.get('page')));
        this.readFiltersFromUrl(params);
        this.hasSearched = this.q.trim().length > 0;
        if (this.hasSearched) {
          this.fetch();
        } else {
          this.request++;
          this.movieItems = [];
          this.tvItems = [];
          this.allItems = [];
          this.loading = false;
          this.error = '';
        }
      });
  }

  onFilterChanged(filter: FilterState): void {
    this.filter = { ...filter };
  }

  applyFilters(): void {
    this.syncFiltersToUrl();
  }

  get currentItems(): MediaCardDto[] {
    if (this.tab === 'movie') return this.movieItems;
    if (this.tab === 'tv') return this.tvItems;
    return this.allItems;
  }

  get currentPage(): number {
    if (this.tab === 'movie') return this.moviePage;
    if (this.tab === 'tv') return this.tvPage;
    return this.allPage;
  }

  get currentTotalPages(): number {
    if (this.tab === 'movie') return this.movieTotalPages;
    if (this.tab === 'tv') return this.tvTotalPages;
    return this.allTotalPages;
  }

  prev(): void {
    if (this.currentPage > 1) this.goToPage(this.currentPage - 1);
  }

  next(): void {
    if (this.currentPage < this.currentTotalPages) this.goToPage(this.currentPage + 1);
  }

  submit(): void {
    const query = this.q.trim();
    if (!query) return;

    if (query === this.currentQueryParams['q'] && this.currentPage === 1) {
      this.fetch();
      return;
    }
    this.navigate({ q: query, page: null });
  }

  setTab(tab: SearchTab): void {
    if (this.tab === tab) return;
    this.navigate({ tab: tab === 'all' ? null : tab, page: null });
  }

  fetch(): void {
    const query = this.q.trim();
    if (!query) {
      this.error = 'Please enter search parameters';
      return;
    }

    const request = ++this.request;
    const tab = this.tab;
    const page = this.currentPage;
    this.loading = true;
    this.error = '';

    const source = tab === 'all'
      ? this.api.searchAll(query, page, this.filter)
      : tab === 'movie'
        ? this.api.searchMovies(query, page, this.filter)
        : this.api.searchTv(query, page, this.filter);

    source.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: response => {
        if (request !== this.request) return;
        if (tab === 'movie') {
          this.movieItems = response.items;
          this.movieTotalPages = response.totalPages;
        } else if (tab === 'tv') {
          this.tvItems = response.items;
          this.tvTotalPages = response.totalPages;
        } else {
          this.allItems = response.items;
          this.allTotalPages = response.totalPages;
        }
        this.hydrateItems(response.items);
        this.loading = false;
      },
      error: err => {
        if (request !== this.request) return;
        this.error = err?.error?.message ?? 'Search failed. Try again';
        this.loading = false;
      },
    });
  }

  retryHydration(target: PersonalTarget): void {
    this.personal.hydrateMany([target])
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe();
  }

  private hydrateItems(items: MediaCardDto[]): void {
    const targets = items.map(personalTargetForCard)
      .filter((target): target is PersonalTarget => target !== null);
    this.personal.hydrateMany(targets)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe();
  }

  private readFiltersFromUrl(params: ParamMap): void {
    this.filter = {
      yearFrom: params.has('yearFrom') ? Number(params.get('yearFrom')) : null,
      yearTo: params.has('yearTo') ? Number(params.get('yearTo')) : null,
      sortBy: params.get('sortBy'),
      sortOrder: (params.get('sortOrder') as 'asc' | 'desc') || 'asc',
    };
  }

  private syncFiltersToUrl(): void {
    this.navigate({
      yearFrom: this.filter.yearFrom,
      yearTo: this.filter.yearTo,
      sortBy: this.filter.sortBy,
      sortOrder: this.filter.sortOrder !== 'asc' ? this.filter.sortOrder : null,
      page: null,
    });
  }

  private setCurrentPage(page: number): void {
    this.moviePage = this.tab === 'movie' ? page : 1;
    this.tvPage = this.tab === 'tv' ? page : 1;
    this.allPage = this.tab === 'all' ? page : 1;
  }

  private goToPage(page: number): void {
    this.navigate({ page: page > 1 ? page : null });
  }

  private navigate(queryParams: Record<string, string | number | null>): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams,
      queryParamsHandling: 'merge',
    });
  }
}

function readTab(value: string | null): SearchTab {
  return value === 'movie' || value === 'tv' ? value : 'all';
}

function readPage(value: string | null): number {
  if (value === null || value.trim() === '') return 1;
  const page = Number(value);
  return Number.isInteger(page) && page > 0 ? page : 1;
}
