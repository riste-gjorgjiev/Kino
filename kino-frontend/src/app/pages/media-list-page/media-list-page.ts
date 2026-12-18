import { Component, DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { combineLatest } from 'rxjs';
import { KinoApiService } from '../../kino-api.service';
import { MediaCardDto } from '../../core/models/media-card.dto';
import { DEFAULT_FILTER, FilterState } from '../../core/models/filter-state.model';
import { FilterControlsComponent } from '../../shared/filter-controls/filter-controls.component';
import { MediaCardComponent } from '../../shared/media-card/media-card.component';
import { SkeletonLoaderComponent } from '../../shared/components/skeleton-loader/skeleton-loader.component';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';

type MoviesCategory = 'popular' | 'trending' | 'upcoming' | 'top-rated';
type TvCategory = 'popular' | 'trending' | 'on-the-air' | 'top-rated';

interface CategoryLink {
  slug: string;
  label: string;
}

const MOVIE_CATEGORIES: CategoryLink[] = [
  { slug: 'popular', label: 'Popular' },
  { slug: 'trending', label: 'Trending' },
  { slug: 'upcoming', label: 'Upcoming' },
  { slug: 'top-rated', label: 'Top Rated' },
];

const TV_CATEGORIES: CategoryLink[] = [
  { slug: 'popular', label: 'Popular' },
  { slug: 'trending', label: 'Trending' },
  { slug: 'on-the-air', label: 'On TV' },
  { slug: 'top-rated', label: 'Top Rated' },
];

@Component({
  selector: 'app-media-list-page',
  imports: [FilterControlsComponent, MediaCardComponent, RouterLink, RouterLinkActive, SkeletonLoaderComponent, EmptyStateComponent],
  templateUrl: './media-list-page.html',
  styleUrl: './media-list-page.css',
})
export class MediaListPage {
  items: MediaCardDto[] = [];
  page = 1;
  totalPages = 1;
  loading = false;
  error = '';

  title = '';
  filter: FilterState = { ...DEFAULT_FILTER };

  media: 'movies' | 'tv' = 'movies';
  category = 'popular';
  categories: CategoryLink[] = MOVIE_CATEGORIES;

  private readonly destroyRef = inject(DestroyRef);

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private api: KinoApiService,
  ) {}

  ngOnInit(): void {
    combineLatest([this.route.data, this.route.paramMap, this.route.queryParamMap])
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.page = pageFromUrl(this.route.snapshot.queryParamMap.get('page'));
        this.readFiltersFromUrl();
        this.load();
      });
  }

  onFilterChanged(filter: FilterState): void {
    this.filter = { ...filter };
  }

  applyFilters(): void {
    this.page = 1;
    this.syncFiltersToUrl();
  }

  private readFiltersFromUrl(): void {
    const queryParams = this.route.snapshot.queryParamMap;
    this.filter = {
      yearFrom: queryParams.has('yearFrom') ? Number(queryParams.get('yearFrom')) : null,
      yearTo: queryParams.has('yearTo') ? Number(queryParams.get('yearTo')) : null,
      sortBy: queryParams.get('sortBy'),
      sortOrder: (queryParams.get('sortOrder') as 'asc' | 'desc') || 'asc',
    };
  }

  private syncFiltersToUrl(): void {
    const queryParams: Record<string, string | number | null> = { page: null };
    if (this.filter.yearFrom != null) queryParams['yearFrom'] = this.filter.yearFrom;
    if (this.filter.yearTo != null) queryParams['yearTo'] = this.filter.yearTo;
    if (this.filter.sortBy) queryParams['sortBy'] = this.filter.sortBy;
    if (this.filter.sortOrder !== 'asc') queryParams['sortOrder'] = this.filter.sortOrder;

    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams,
      queryParamsHandling: 'merge',
    });
  }

  load(): void {
    const path = this.route.snapshot.url[0]?.path;
    const data = this.route.snapshot.data;
    this.media = data['media'] === 'tv' || path === 'tv' || path === 'shows' ? 'tv' : 'movies';
    this.categories = this.media === 'movies' ? MOVIE_CATEGORIES : TV_CATEGORIES;

    const requestedCategory =
      this.route.snapshot.queryParamMap.get('category')
      ?? this.route.snapshot.paramMap.get('category')
      ?? data['category']
      ?? 'popular';
    this.category = this.categories.some(tab => tab.slug === requestedCategory)
      ? requestedCategory
      : 'popular';
    this.title = this.makeTitle(this.media, this.category);

    this.loading = true;
    this.error = '';

    const request = this.media === 'movies'
      ? this.fetchMovies(this.category as MoviesCategory, this.page)
      : this.fetchTv(this.category as TvCategory, this.page);

    request.subscribe({
      next: res => {
        this.items = res.items;
        this.page = res.page;
        this.totalPages = res.totalPages;
        this.loading = false;
      },
      error: err => {
        this.error = 'Failed to load content. Please try again.';
        this.loading = false;
        console.error(err);
      },
    });
  }

  private fetchMovies(category: MoviesCategory, page: number) {
    switch (category) {
      case 'trending': return this.api.trendingMovies('week', page, this.filter);
      case 'upcoming': return this.api.upcomingMovies(page, this.filter);
      case 'top-rated': return this.api.topRatedMovies(page, this.filter);
      case 'popular':
      default: return this.api.popularMovies(page, this.filter);
    }
  }

  private fetchTv(category: TvCategory, page: number) {
    switch (category) {
      case 'trending': return this.api.trendingTv('week', page, this.filter);
      case 'on-the-air': return this.api.onTheAirTv(page, this.filter);
      case 'top-rated': return this.api.topRatedTv(page, this.filter);
      case 'popular':
      default: return this.api.popularTv(page, this.filter);
    }
  }

  private makeTitle(media: string, category: string): string {
    const label = media === 'movies' ? 'Movies' : 'TV';
    const formatted = category
      .split('-')
      .map(word => `${word.charAt(0).toUpperCase()}${word.slice(1)}`)
      .join(' ');
    return `${label} · ${formatted}`;
  }

  prev(): void {
    if (this.page > 1) this.goToPage(this.page - 1);
  }

  next(): void {
    if (this.page < this.totalPages) this.goToPage(this.page + 1);
  }

  private goToPage(page: number): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { page: page > 1 ? page : null },
      queryParamsHandling: 'merge',
    });
  }
}

function pageFromUrl(value: string | null): number {
  const page = Number(value);
  return Number.isInteger(page) && page > 0 ? page : 1;
}
