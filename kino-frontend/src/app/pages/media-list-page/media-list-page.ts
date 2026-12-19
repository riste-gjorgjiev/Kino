import { Component, DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, ParamMap, Router, RouterLink } from '@angular/router';
import { combineLatest } from 'rxjs';
import { KinoApiService } from '../../kino-api.service';
import { MediaCardDto } from '../../core/models/media-card.dto';
import {
  BrowseFilterPatch,
  BrowseMedia,
  BrowseState,
  DEFAULT_BROWSE_STATE,
  RecentReviewDto,
  browseRequestParams,
  clearBrowseQueryParams,
  isBrowseFiltered,
  normalizeBrowseQuery,
} from '../../core/models/browse.models';
import { PersonalTarget, personalTargetForCard, toStars } from '../../core/models/personal.models';
import { PersonalService } from '../../core/personal/personal.service';
import { BrowseFilterBarComponent } from '../../shared/browse-filter-bar/browse-filter-bar.component';
import { SearchAutocompleteComponent } from '../../shared/search-autocomplete/search-autocomplete.component';
import { MediaCardComponent } from '../../shared/media-card/media-card.component';
import { SkeletonLoaderComponent } from '../../shared/components/skeleton-loader/skeleton-loader.component';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';

@Component({
  selector: 'app-media-list-page',
  imports: [
    RouterLink,
    BrowseFilterBarComponent,
    SearchAutocompleteComponent,
    MediaCardComponent,
    SkeletonLoaderComponent,
    EmptyStateComponent,
  ],
  templateUrl: './media-list-page.html',
  styleUrl: './media-list-page.css',
})
export class MediaListPage {
  items: MediaCardDto[] = [];
  totalPages = 1;
  totalResults = 0;
  loading = false;
  error = '';
  validationError = '';

  readonly state: BrowseState = { ...DEFAULT_BROWSE_STATE };
  media: BrowseMedia = 'movies';

  recentItems: RecentReviewDto[] = [];
  recentLoading = false;
  recentError = '';
  readonly stars = [1, 2, 3, 4, 5];

  private currentQueryParams: Record<string, string | number | null> = {};
  private readonly personal = inject(PersonalService);
  private readonly destroyRef = inject(DestroyRef);
  private browseRequest = 0;
  private recentRequest = 0;

  constructor(
    private readonly route: ActivatedRoute,
    private readonly router: Router,
    private readonly api: KinoApiService,
  ) {}

  ngOnInit(): void {
    combineLatest([this.route.data, this.route.queryParamMap])
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(([data, params]) => this.applyRoute(data, params));
  }

  get page(): number {
    return this.state.page;
  }

  get isFiltered(): boolean {
    return isBrowseFiltered(this.state);
  }

  get showDefaultHero(): boolean {
    return !this.isFiltered && this.page === 1;
  }

  get mediaLabel(): string {
    return this.media === 'movies' ? 'Films' : 'Shows';
  }

  get pageTitle(): string {
    return `${this.isFiltered ? 'Discover' : 'Browse'} ${this.mediaLabel}`;
  }

  get weeklyTitle(): string {
    return `Popular ${this.mediaLabel} This Week`;
  }

  get gridTitle(): string {
    if (this.isFiltered) return `${this.mediaLabel} results`;
    return this.page === 1 ? `All ${this.mediaLabel} This Week` : this.weeklyTitle;
  }

  get resultNoun(): string {
    if (this.media === 'movies') return this.totalResults === 1 ? 'film' : 'films';
    return this.totalResults === 1 ? 'show' : 'shows';
  }

  get featuredItem(): MediaCardDto | null {
    return this.items[0] ?? null;
  }

  get heroSideItems(): MediaCardDto[] {
    // Six side cards pair with the featured poster: two full rows on phones and tablets.
    return this.items.slice(1, 7);
  }

  get searchScope(): 'movie' | 'tv' {
    return this.media === 'movies' ? 'movie' : 'tv';
  }

  get searchPlaceholder(): string {
    return this.media === 'movies' ? 'Find a film' : 'Find a show';
  }

  get searchInputId(): string {
    return this.media === 'movies' ? 'browse-film-search' : 'browse-show-search';
  }

  onFilterChange(patch: BrowseFilterPatch): void {
    const queryParams: Record<string, string | number | null> = { ...this.currentQueryParams };
    for (const [key, value] of Object.entries(patch)) {
      if (value === null || value === undefined) {
        delete queryParams[key];
      } else {
        queryParams[key] = value;
      }
    }
    // Every filter/sort change returns to page 1; the URL emission performs the load.
    delete queryParams['page'];
    this.navigate(queryParams);
  }

  clearFilters(): void {
    this.navigate(clearBrowseQueryParams(this.currentQueryParams));
  }

  emptyAction(): void {
    if (this.isFiltered || this.validationError) this.clearFilters();
    else this.load();
  }

  prev(): void {
    if (this.page > 1) this.goToPage(this.page - 1);
  }

  next(): void {
    if (this.page < this.totalPages && this.page < 500) this.goToPage(this.page + 1);
  }

  load(): void {
    if (this.validationError) return;
    const request = ++this.browseRequest;
    this.loading = true;
    this.error = '';
    const params = browseRequestParams(this.state);
    const source = this.media === 'movies'
      ? this.api.browseMovies(params)
      : this.api.browseTv(params);

    source.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: response => {
        if (request !== this.browseRequest) return;
        this.items = response.items ?? [];
        this.hydrateItems(this.items);
        this.totalPages = Math.max(0, response.totalPages);
        this.totalResults = response.totalResults ?? this.items.length;
        this.loading = false;
      },
      error: () => {
        if (request !== this.browseRequest) return;
        this.items = [];
        this.totalPages = 0;
        this.totalResults = 0;
        this.error = 'Failed to load this catalog. Please try again.';
        this.loading = false;
      },
    });
  }

  loadRecent(): void {
    if (!this.showDefaultHero) {
      this.invalidateRecent();
      return;
    }
    const request = ++this.recentRequest;
    this.recentLoading = true;
    this.recentError = '';
    this.api.recentReviews().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: items => {
        if (request !== this.recentRequest) return;
        this.recentItems = items.slice(0, 6);
        this.recentLoading = false;
      },
      error: () => {
        if (request !== this.recentRequest) return;
        // Recent reviews are supplemental: never block or replace the catalog.
        this.recentItems = [];
        this.recentError = 'Recently reviewed titles are unavailable.';
        this.recentLoading = false;
      },
    });
  }

  detailLink(item: MediaCardDto): unknown[] {
    return item.mediaType === 'MOVIE'
      ? ['/movies/details', item.id]
      : ['/tv/details', item.id];
  }

  recentLink(item: RecentReviewDto): unknown[] {
    return item.mediaType === 'MOVIE'
      ? ['/movies/details', item.detailId]
      : ['/tv/details', item.detailId];
  }

  recentQueryParams(item: RecentReviewDto): Record<string, number> {
    if (item.itemType === 'EPISODE' && item.seasonNumber !== null && item.episodeNumber !== null) {
      return { seasonNumber: item.seasonNumber, episodeNumber: item.episodeNumber };
    }
    return {};
  }

  recentTypeLabel(item: RecentReviewDto): string {
    if (item.itemType === 'EPISODE') return 'Episode';
    return item.mediaType === 'MOVIE' ? 'Film' : 'Show';
  }

  episodeCode(item: RecentReviewDto): string {
    if (item.seasonNumber === null || item.episodeNumber === null) return '';
    return `S${item.seasonNumber} E${item.episodeNumber}`;
  }

  recentYear(item: RecentReviewDto): string {
    return item.releaseDate?.slice(0, 4) ?? '';
  }

  scoreValue(item: RecentReviewDto): string {
    return toStars(item.score).toFixed(1);
  }

  scoreLabel(item: RecentReviewDto): string {
    return `${this.scoreValue(item)} out of 5 stars`;
  }

  starFill(star: number, score: number | null): number {
    if (score === null) return 0;
    return Math.min(1, Math.max(0, toStars(score) - (star - 1)));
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

  private applyRoute(data: Record<string, unknown>, params: ParamMap): void {
    // Route data chooses only the media endpoint; every filter comes from the URL.
    this.media = data['media'] === 'tv' ? 'tv' : 'movies';
    const normalized = normalizeBrowseQuery(params);
    Object.assign(this.state, normalized.state);
    this.currentQueryParams = { ...normalized.queryParams };
    this.validationError = normalized.errors.join(' ');
    this.error = '';

    if (normalized.errors.length > 0) {
      this.browseRequest++;
      this.items = [];
      this.totalPages = 0;
      this.totalResults = 0;
      this.loading = false;
      this.invalidateRecent();
      return;
    }

    if (normalized.changed) {
      // Replace the legacy entry, and do not load using the previous page's state.
      // Invalidate any request belonging to the URL we are replacing.
      this.browseRequest++;
      this.loading = true;
      this.invalidateRecent();
      this.navigate(normalized.queryParams, true);
      return;
    }

    this.load();
    if (this.showDefaultHero) this.loadRecent();
    else this.invalidateRecent();
  }

  private invalidateRecent(): void {
    this.recentRequest++;
    this.recentItems = [];
    this.recentLoading = false;
    this.recentError = '';
  }

  private goToPage(page: number): void {
    if (page < 1 || page > 500) return;
    const queryParams = { ...this.currentQueryParams };
    if (page === 1) delete queryParams['page'];
    else queryParams['page'] = page;
    this.navigate(queryParams);
  }

  private navigate(queryParams: Record<string, string | number | null>, replaceUrl = false): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams,
      replaceUrl,
    });
  }
}
