import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { NgClass } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, ParamMap, Router, RouterLink } from '@angular/router';
import { Observable, Subscription } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { ProfileService } from '../../core/profile/profile.service';
import { DiaryService } from '../../core/diary/diary.service';
import { WatchedService } from '../../core/watched/watched.service';
import { FavoriteService, targetOfEntry } from '../../core/favorites/favorite.service';
import { ReviewService } from '../../core/reviews/review.service';
import { PersonalService } from '../../core/personal/personal.service';
import { LogModalService } from '../../core/logs/log-modal.service';
import { describeError } from '../../core/forms/describe-error';
import {
  EnabledProfileTab,
  PinnedFavoriteDto,
  ProfileSummaryDto,
  ProfileTab,
  emptyPinnedFavorite,
} from '../../core/models/profile.models';
import { FavoriteEntryDto, PersonalTarget, toStars } from '../../core/models/personal.models';
import { MediaItemType, WatchlistEntryDto } from '../../core/models/watchlist.models';
import { ReviewDto, SaveReviewRequest } from '../../core/models/review.models';
import { WatchedEntryDto, WatchedListParams } from '../../core/models/watched.models';
import { DiaryEntryDto } from '../../core/models/diary.models';
import { MediaCardDto } from '../../core/models/media-card.dto';
import {
  StoredMediaRow,
  storedDetailLink,
  storedDetailQueryParams,
  storedMediaCard,
  storedTarget,
} from '../../core/models/stored-media.models';
import { PagedResponseDto } from '../../core/models/paged-response.dto';
import { MediaCardComponent } from '../../shared/media-card/media-card.component';
import { WatchlistCardComponent } from '../../shared/watchlist-card/watchlist-card.component';
import { RatingsHistogramComponent } from '../../shared/ratings-histogram/ratings-histogram.component';
import { StarDisplayComponent } from '../../shared/star-display/star-display.component';
import { SkeletonLoaderComponent } from '../../shared/components/skeleton-loader/skeleton-loader.component';

interface TabDef {
  value: ProfileTab;
  label: string;
  disabled?: boolean;
  standalone?: boolean;
}

interface DiaryGroup {
  key: string;
  label: string;
  entries: DiaryEntryDto[];
}

type ProfileRow = WatchedEntryDto | DiaryEntryDto | ReviewDto | FavoriteEntryDto;
type MediaFilter = MediaItemType | 'ALL';
type WatchedSort = NonNullable<WatchedListParams['sortBy']>;
type SortOrder = 'asc' | 'desc';
type OverviewSection = 'watched' | 'reviews' | 'watchlist' | 'diary';

const TABS: TabDef[] = [
  { value: 'profile', label: 'Profile' },
  { value: 'watched', label: 'Watched' },
  { value: 'diary', label: 'Diary' },
  { value: 'reviews', label: 'Reviews' },
  { value: 'watchlist', label: 'Watchlist', standalone: true },
  { value: 'likes', label: 'Likes' },
  { value: 'lists', label: 'Lists', disabled: true },
  { value: 'network', label: 'Network', disabled: true },
];

const MEDIA_TYPES: MediaItemType[] = ['MOVIE', 'TV', 'EPISODE'];
const WATCHED_SORTS: WatchedSort[] = ['recent', 'title', 'releaseDate', 'rating'];
const PIN_SLOTS = [1, 2, 3, 4];
const REVIEW_SNIPPET_LENGTH = 240;
const MAX_REVIEW_BODY = 5000;

/**
 * Private member profile with URL-driven tabs, current watched markers, dated
 * diary history, REVIEW-only messages, Likes and four pinned favorites.
 */
@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [
    NgClass,
    FormsModule,
    RouterLink,
    MediaCardComponent,
    WatchlistCardComponent,
    RatingsHistogramComponent,
    StarDisplayComponent,
    SkeletonLoaderComponent,
  ],
  templateUrl: './profile.html',
  styleUrl: './profile.css',
})
export class Profile implements OnInit, OnDestroy {
  private readonly auth = inject(AuthService);
  private readonly profile = inject(ProfileService);
  private readonly diary = inject(DiaryService);
  private readonly watched = inject(WatchedService);
  private readonly favoriteService = inject(FavoriteService);
  private readonly reviewService = inject(ReviewService);
  private readonly personal = inject(PersonalService);
  private readonly logModal = inject(LogModalService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly user = this.auth.user;
  readonly tabs = TABS;
  readonly pinSlots = PIN_SLOTS;
  readonly mediaTypes = MEDIA_TYPES;
  readonly watchedSorts: { value: WatchedSort; label: string }[] = [
    { value: 'recent', label: 'Recently watched' },
    { value: 'title', label: 'Title' },
    { value: 'releaseDate', label: 'Release date' },
    { value: 'rating', label: 'Personal rating' },
  ];
  readonly scoreOptions = Array.from({ length: 10 }, (_, index) => index + 1);
  readonly todayMax = today();
  readonly maxReviewBody = MAX_REVIEW_BODY;

  readonly summary = signal<ProfileSummaryDto | null>(null);
  readonly summaryLoading = signal(true);
  readonly summaryError = signal('');

  private readonly tabState = signal<EnabledProfileTab>('profile');
  get tab(): EnabledProfileTab {
    return this.tabState();
  }
  set tab(value: EnabledProfileTab) {
    this.tabState.set(value);
  }

  page = 1;
  totalPages = 1;
  totalResults = 0;
  mediaType: MediaFilter = 'ALL';
  minRating: number | null = null;
  sortBy: WatchedSort = 'recent';
  sortOrder: SortOrder = 'desc';
  year: number | null = null;
  focusReviewId: number | null = null;

  readonly rows = signal<ProfileRow[]>([]);
  readonly loading = signal(false);
  readonly error = signal('');

  readonly recentWatched = signal<WatchedEntryDto[]>([]);
  readonly recentWatchedLoading = signal(false);
  readonly recentWatchedError = signal('');
  readonly recentReviews = signal<ReviewDto[]>([]);
  readonly recentReviewsLoading = signal(false);
  readonly recentReviewsError = signal('');
  readonly watchlistPreview = signal<WatchlistEntryDto[]>([]);
  readonly watchlistPreviewLoading = signal(false);
  readonly watchlistPreviewError = signal('');
  readonly diaryPreview = signal<DiaryEntryDto[]>([]);
  readonly diaryPreviewLoading = signal(false);
  readonly diaryPreviewError = signal('');

  readonly pinPickerOpen = signal(false);
  readonly pinSlot = signal(1);
  readonly pinRows = signal<FavoriteEntryDto[]>([]);
  readonly pinLoading = signal(false);
  readonly pinError = signal('');
  readonly pinPending = signal(false);
  readonly pinMutationError = signal('');
  readonly notice = signal('');
  pinPage = 1;
  pinTotalPages = 1;

  readonly removingRows = signal<ReadonlySet<string>>(new Set());
  readonly rowErrors = signal<ReadonlyMap<string, string>>(new Map());
  readonly editingReviewId = signal<number | null>(null);
  readonly reviewSaving = signal(false);
  readonly removingReviewId = signal<number | null>(null);
  readonly reviewError = signal('');
  readonly reviewErrors = signal<ReadonlyMap<number, string>>(new Map());
  readonly expandedReviews = signal<ReadonlySet<number>>(new Set());
  editBody = '';
  editScore: number | null = null;
  editWatchedOn = '';
  editRewatch = false;

  private readonly sub = new Subscription();
  private currentParams: Record<string, string> = {};
  private tabRequest = 0;
  private summaryRequest = 0;
  private overviewGeneration = 0;
  private pinRequest = 0;

  ngOnInit(): void {
    this.loadSummary();
    this.sub.add(this.logModal.saved.subscribe(() => this.refreshAfterMutation()));
    this.sub.add(this.route.queryParamMap.subscribe(params => {
      if (this.readUrl(params)) return;
      this.loadActiveTab();
    }));
  }

  ngOnDestroy(): void {
    this.sub.unsubscribe();
    this.tabRequest++;
    this.summaryRequest++;
    this.overviewGeneration++;
    this.pinRequest++;
  }

  tabCount(tab: ProfileTab): number | null {
    const summary = this.summary();
    if (!summary) return null;
    switch (tab) {
      case 'watched': return summary.watchedCount;
      case 'reviews': return summary.reviewsCount;
      case 'watchlist': return summary.watchlistCount;
      case 'likes': return summary.likesCount;
      default: return null;
    }
  }

  showTabCount(tab: ProfileTab): boolean {
    return tab === 'watched' || tab === 'reviews' || tab === 'watchlist' || tab === 'likes';
  }

  isActive(tab: ProfileTab): boolean {
    return tab === this.tab;
  }

  setTab(tab: ProfileTab): void {
    if (tab === 'favorites') tab = 'likes';
    else if (tab === 'ratings') tab = 'watched';
    else if (tab === 'overview') tab = 'profile';
    const definition = this.tabs.find(item => item.value === tab);
    if (!definition || definition.disabled) return;
    if (definition.standalone || tab === 'watchlist') {
      void this.router.navigate(['/watchlist'], {
        queryParams: this.watchlistTabQuery(),
        replaceUrl: true,
      });
      return;
    }
    if (tab === this.tab) return;

    const queryParams: Record<string, string> = { ...this.currentParams };
    for (const key of ['tab', 'page', 'mediaType', 'minRating', 'sortBy', 'sortOrder', 'year', 'type', 'review']) {
      delete queryParams[key];
    }
    if (tab !== 'profile') queryParams['tab'] = tab;
    // Media type is the one filter shared by Watched and Diary.
    const carriedMediaType = this.currentParams['mediaType']?.toUpperCase();
    if ((tab === 'watched' || tab === 'diary') && this.validMediaType(carriedMediaType)) {
      queryParams['mediaType'] = carriedMediaType;
    }
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams,
      replaceUrl: true,
    });
  }

  onTabKeydown(event: KeyboardEvent, current: ProfileTab): void {
    const enabled = this.tabs.filter(tab => !tab.disabled);
    const index = enabled.findIndex(tab => tab.value === current);
    if (index < 0) return;
    let nextIndex: number | null = null;
    switch (event.key) {
      case 'ArrowRight': nextIndex = (index + 1) % enabled.length; break;
      case 'ArrowLeft': nextIndex = (index - 1 + enabled.length) % enabled.length; break;
      case 'Home': nextIndex = 0; break;
      case 'End': nextIndex = enabled.length - 1; break;
      default: return;
    }
    event.preventDefault();
    const next = enabled[nextIndex];
    this.setTab(next.value);
    if (typeof document !== 'undefined') {
      setTimeout(() => document.querySelector<HTMLElement>(`[data-tab="${next.value}"]`)?.focus());
    }
  }

  watchlistTabQuery(): Record<string, string> {
    const query: Record<string, string> = { ...this.currentParams };
    for (const key of ['tab', 'page', 'mediaType', 'minRating', 'year', 'review']) {
      delete query[key];
    }
    if (query['sortBy'] === 'recent') query['sortBy'] = 'added';
    if (query['sortBy'] && !['added', 'title', 'releaseDate', 'rating'].includes(query['sortBy'])) {
      delete query['sortBy'];
    }
    if (query['sortOrder'] && !['asc', 'desc'].includes(query['sortOrder'])) delete query['sortOrder'];
    if (query['type'] && !MEDIA_TYPES.includes(query['type'].toUpperCase() as MediaItemType)) {
      delete query['type'];
    }
    return query;
  }

  setMediaType(value: string): void {
    const normalized = value.toUpperCase();
    const mediaType = this.validMediaType(normalized) ? normalized as MediaItemType : 'ALL';
    if (mediaType === this.mediaType) return;
    this.updateQuery({ mediaType: mediaType === 'ALL' ? null : mediaType }, true);
  }

  setMinRating(value: string): void {
    const parsed = Number(value);
    const minRating = Number.isInteger(parsed) && parsed >= 1 && parsed <= 10 ? parsed : null;
    if (minRating === this.minRating) return;
    this.updateQuery({ minRating: minRating == null ? null : String(minRating) }, true);
  }

  setSortBy(value: string): void {
    const sortBy = WATCHED_SORTS.includes(value as WatchedSort) ? value as WatchedSort : 'recent';
    if (sortBy === this.sortBy) return;
    this.updateQuery({
      sortBy: sortBy === 'recent' ? null : sortBy,
      sortOrder: sortBy === 'recent' ? null : 'asc',
    }, true);
  }

  setSortOrder(value: string): void {
    const sortOrder: SortOrder = value === 'asc' ? 'asc' : 'desc';
    if (sortOrder === this.sortOrder) return;
    this.updateQuery({ sortOrder: sortOrder === 'asc' ? 'asc' : null }, true);
  }

  setYear(value: string): void {
    const parsed = Number(value);
    const year = value && Number.isInteger(parsed) && parsed >= 1000 && parsed <= 9999 ? parsed : null;
    if (year === this.year) return;
    this.updateQuery({ year: year == null ? null : String(year) }, true);
  }

  prev(): void {
    if (this.page > 1) this.goToPage(this.page - 1);
  }

  next(): void {
    if (this.page < this.totalPages) this.goToPage(this.page + 1);
  }

  goToPage(page: number): void {
    const normalized = Math.max(1, page);
    if (normalized === this.page) return;
    this.updateQuery({ page: String(normalized), review: null });
  }

  retry(): void {
    this.loadActiveTab();
  }

  loadSummary(): void {
    const request = ++this.summaryRequest;
    this.summaryLoading.set(true);
    this.summaryError.set('');
    this.sub.add(this.profile.summary().subscribe({
      next: summary => {
        if (request !== this.summaryRequest) return;
        this.summary.set(summary);
        this.summaryLoading.set(false);
      },
      error: error => {
        if (request !== this.summaryRequest) return;
        this.summaryError.set(describeError(error, 'Could not load your stats.'));
        this.summaryLoading.set(false);
      },
    }));
  }

  retryOverview(section: OverviewSection): void {
    const generation = this.overviewGeneration;
    switch (section) {
      case 'watched': this.loadOverviewWatched(generation); break;
      case 'reviews': this.loadOverviewReviews(generation); break;
      case 'watchlist': this.loadOverviewWatchlist(generation); break;
      case 'diary': this.loadOverviewDiary(generation); break;
    }
  }

  readonly confirmFavoriteChange = (target: PersonalTarget, next: boolean): boolean => {
    if (next) return true;
    const pinned = this.pins.some(pin => pin.favoriteItemId != null
      && pin.tmdbId === target.tmdbId && pin.itemType === target.mediaType);
    return !pinned || window.confirm(
      'This title is pinned. Unliking it will also remove its profile pin. Continue?',
    );
  };

  onPersonalChanged(): void {
    this.refreshAfterMutation();
  }

  retryHydration(target: PersonalTarget): void {
    this.sub.add(this.personal.hydrateMany([target]).subscribe({ error: () => undefined }));
  }

  // ---------- Stored-row adapters and display helpers ----------

  isWatchedRow(row: ProfileRow): row is WatchedEntryDto {
    return 'watchedAt' in row;
  }

  mediaItem(row: ProfileRow): MediaCardDto {
    return storedMediaCard(row as StoredMediaRow);
  }

  targetFor(row: ProfileRow): PersonalTarget | null {
    return storedTarget(row as StoredMediaRow);
  }

  linkOf(row: ProfileRow): unknown[] {
    return storedDetailLink(row as StoredMediaRow);
  }

  queryParamsOf(row: ProfileRow): Record<string, number> {
    return storedDetailQueryParams(row as StoredMediaRow);
  }

  titleOf(row: ProfileRow): string {
    return row.title || 'Unknown title';
  }

  yearOf(row: ProfileRow): string {
    const explicit = 'releaseYear' in row ? row.releaseYear : null;
    return explicit?.toString() || row.releaseDate?.slice(0, 4) || '';
  }

  subtitleOf(row: ProfileRow): string {
    if (row.itemType !== 'EPISODE') return '';
    const subtitle = row.subtitle ?? '';
    const code = row.seasonNumber != null && row.episodeNumber != null
      ? `S${row.seasonNumber}E${row.episodeNumber}`
      : '';
    return [code, subtitle].filter(Boolean).join(' · ');
  }

  tmdbRating(row: ProfileRow): string {
    const rating = 'rating' in row ? row.rating : null;
    return rating == null ? '—' : rating.toFixed(1);
  }

  starScoreLabel(score: number): string {
    return `${toStars(score)} / 5`;
  }

  personalStars(row: ProfileRow): number | null {
    if (this.isWatchedRow(row)) {
      const target = this.targetFor(row);
      const current = target ? this.personal.state(target) : null;
      const raw = current?.rating !== undefined ? current.rating : row.personal?.rating;
      return raw == null ? null : toStars(raw);
    }
    const review = row as ReviewDto;
    return review.ratingStars ?? (review.score == null ? null : toStars(review.score));
  }

  likedFor(row: ProfileRow): boolean | null {
    if (this.isWatchedRow(row)) {
      const target = this.targetFor(row);
      const current = target ? this.personal.state(target) : null;
      return current?.favorite ?? row.personal?.favorite ?? false;
    }
    return (row as ReviewDto).liked ?? null;
  }

  hasReviewFor(row: ProfileRow): boolean {
    return this.isWatchedRow(row) ? row.hasReview ?? false : this.isReviewEntry(row);
  }

  isRewatch(row: ProfileRow): boolean {
    return 'rewatch' in row && row.rewatch;
  }

  watchedOnOf(row: ProfileRow): string {
    return 'watchedOn' in row ? row.watchedOn ?? '' : '';
  }

  bodyOf(row: ProfileRow): string {
    return 'body' in row ? row.body : '';
  }

  isReviewEntry(row: ProfileRow, assumeReviewEndpoint = false): boolean {
    if (!('body' in row)) return false;
    if (row.entryType != null) return row.entryType === 'REVIEW';
    // /reviews/mine is REVIEW-only even for older fixtures which omit the
    // optional discriminator. Mixed diary reads never infer REVIEW from body.
    return assumeReviewEndpoint || this.tab === 'reviews';
  }

  entryTypeLabel(row: ProfileRow): string {
    return this.isReviewEntry(row) ? 'Review' : 'Watch';
  }

  reviewLinkQuery(row: ProfileRow): Record<string, string | number> {
    const query: Record<string, string | number> = { ...this.currentParams, tab: 'reviews', review: row.id };
    for (const key of ['page', 'mediaType', 'minRating', 'sortBy', 'sortOrder', 'year', 'type']) {
      delete query[key];
    }
    return query;
  }

  reviewText(row: ProfileRow): string {
    const body = this.bodyOf(row);
    if (this.expandedReviews().has(row.id) || body.length <= REVIEW_SNIPPET_LENGTH) return body;
    return `${body.slice(0, REVIEW_SNIPPET_LENGTH).trimEnd()}…`;
  }

  isExpanded(id: number): boolean {
    return this.expandedReviews().has(id);
  }

  toggleExpanded(id: number): void {
    this.expandedReviews.update(current => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  needsExpansion(row: ProfileRow): boolean {
    return this.bodyOf(row).length > REVIEW_SNIPPET_LENGTH;
  }

  get diaryGroups(): DiaryGroup[] {
    const groups = new Map<string, DiaryGroup>();
    const entries = this.rows()
      .filter((row): row is DiaryEntryDto => 'watchedOn' in row)
      .sort((left, right) => (right.watchedOn ?? '').localeCompare(left.watchedOn ?? ''));
    for (const entry of entries) {
      const key = entry.watchedOn?.slice(0, 7) || 'unknown';
      let group = groups.get(key);
      if (!group) {
        group = { key, label: monthLabel(key), entries: [] };
        groups.set(key, group);
      }
      group.entries.push(entry);
    }
    return [...groups.values()];
  }

  dayOf(row: ProfileRow): string {
    const date = this.watchedOnOf(row);
    if (!date) return '—';
    const parsed = new Date(date.length === 10 ? `${date}T00:00:00Z` : date);
    return Number.isNaN(parsed.getTime()) ? date : String(parsed.getUTCDate());
  }

  formatWatchedDate(row: ProfileRow): string {
    const date = this.watchedOnOf(row);
    if (!date) return 'Unknown date';
    const parsed = new Date(date.length === 10 ? `${date}T00:00:00Z` : date);
    if (Number.isNaN(parsed.getTime())) return date;
    return parsed.toLocaleDateString('en-US', {
      month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC',
    });
  }

  // ---------- Pins ----------

  get pins(): PinnedFavoriteDto[] {
    const listed = this.summary()?.pinnedFavorites ?? [];
    const zeroBased = listed.some(pin => pin.slotPosition === 0) && !listed.some(pin => pin.slotPosition === 4);
    return PIN_SLOTS.map((slot, index) => {
      const pin = zeroBased
        ? listed[index]
        : listed.find(item => item.slotPosition === slot) ?? listed[index];
      return pin ? { ...pin, slotPosition: slot } : emptyPinnedFavorite(slot);
    });
  }

  get selectedPin(): PinnedFavoriteDto {
    return this.pins.find(pin => pin.slotPosition === this.pinSlot()) ?? emptyPinnedFavorite(this.pinSlot());
  }

  openPinPicker(slot = 1): void {
    this.pinSlot.set(PIN_SLOTS.includes(slot) ? slot : 1);
    this.pinPickerOpen.set(true);
    this.pinMutationError.set('');
    this.notice.set('');
    this.pinPage = 1;
    this.loadPinLikes();
  }

  closePinPicker(): void {
    this.pinPickerOpen.set(false);
    this.pinRequest++;
    this.pinPending.set(false);
  }

  selectPinSlot(slot: number): void {
    if (!PIN_SLOTS.includes(slot)) return;
    this.pinSlot.set(slot);
    this.pinMutationError.set('');
  }

  loadPinLikes(): void {
    const request = ++this.pinRequest;
    this.pinLoading.set(true);
    this.pinError.set('');
    this.sub.add(this.profile.favorites(this.pinPage).subscribe({
      next: response => {
        if (request !== this.pinRequest) return;
        this.pinRows.set(response.items.filter(entry => entry.itemType === 'MOVIE' || entry.itemType === 'TV'));
        this.pinTotalPages = Math.max(1, response.totalPages);
        this.pinLoading.set(false);
      },
      error: error => {
        if (request !== this.pinRequest) return;
        this.pinError.set(describeError(error, 'Could not load your Likes.'));
        this.pinLoading.set(false);
      },
    }));
  }

  goToPinPage(page: number): void {
    if (page < 1 || page > this.pinTotalPages || page === this.pinPage) return;
    this.pinPage = page;
    this.loadPinLikes();
  }

  pinDisabledReason(entry: FavoriteEntryDto): string {
    if (this.pinPending()) return 'Save in progress';
    const slot = this.pinSlotForEntry(entry);
    if (slot === this.pinSlot()) return 'Pinned in this slot';
    if (slot != null) return `Already pinned in slot ${slot}`;
    return '';
  }

  pinActionLabel(entry: FavoriteEntryDto): string {
    const reason = this.pinDisabledReason(entry);
    if (reason) return reason;
    return this.selectedPin.favoriteItemId == null ? `Pin to slot ${this.pinSlot()}` : `Replace slot ${this.pinSlot()}`;
  }

  pinEntry(entry: FavoriteEntryDto): void {
    if (this.pinDisabledReason(entry)) return;
    const slot = this.pinSlot();
    this.pinPending.set(true);
    this.pinMutationError.set('');
    this.notice.set('');
    this.sub.add(this.profile.pin(slot, entry.id).subscribe({
      next: pinned => {
        this.pinPending.set(false);
        this.summary.update(current => current ? {
          ...current,
          pinnedFavorites: current.pinnedFavorites.map(item => item.slotPosition === slot ? pinned : item),
        } : current);
        this.notice.set(`${entry.title || 'Title'} pinned to slot ${slot}.`);
        this.loadSummary();
      },
      error: error => {
        this.pinPending.set(false);
        this.pinMutationError.set(describeError(error, 'Could not pin this Like. It may already be pinned in another slot.'));
      },
    }));
  }

  unpin(slot = this.pinSlot()): void {
    if (this.pinPending()) return;
    this.pinPending.set(true);
    this.pinMutationError.set('');
    this.notice.set('');
    this.sub.add(this.profile.unpin(slot).subscribe({
      next: () => {
        this.pinPending.set(false);
        this.summary.update(current => current ? {
          ...current,
          pinnedFavorites: current.pinnedFavorites.map(item => item.slotPosition === slot ? emptyPinnedFavorite(slot) : item),
        } : current);
        this.notice.set('Pin removed. The title remains in your Likes.');
        this.loadSummary();
      },
      error: error => {
        this.pinPending.set(false);
        this.pinMutationError.set(describeError(error, 'Could not remove this pin.'));
      },
    }));
  }

  pinSlotForEntry(entry: FavoriteEntryDto): number | null {
    const target = storedTarget(entry);
    const pin = this.pins.find(item => item.favoriteItemId === entry.id || (
      target && item.tmdbId === target.tmdbId && item.itemType === target.mediaType
    ));
    if (!pin || (pin.favoriteItemId == null && pin.tmdbId == null)) return null;
    return pin.slotPosition;
  }

  isPinned(entry: FavoriteEntryDto): boolean {
    return this.pinSlotForEntry(entry) != null;
  }

  pinMediaItem(pin: PinnedFavoriteDto): MediaCardDto {
    return {
      id: pin.detailId ?? pin.tmdbId ?? 0,
      mediaType: pin.mediaType ?? 'MOVIE',
      title: pin.title || 'Unknown title',
      posterUrl: pin.posterUrl,
      rating: null,
      date: pin.releaseDate,
    };
  }

  pinLink(pin: PinnedFavoriteDto): unknown[] {
    const id = pin.detailId ?? pin.tmdbId;
    return pin.mediaType === 'TV' ? ['/tv/details', id] : ['/movies/details', id];
  }

  // ---------- Likes ----------

  removeFavorite(entry: FavoriteEntryDto): void {
    if (this.isPinned(entry) && !window.confirm(
      'This title is pinned. Unliking it will also remove its profile pin. Continue?',
    )) return;
    const target = targetOfEntry(entry);
    this.favoriteService.seed(target, true, entry.id);
    this.removeRow(entry.id, () => this.favoriteService.remove(target));
  }

  isRemoving(id: number): boolean {
    return this.removingRows().has(`likes:${id}`);
  }

  rowError(id: number): string {
    return this.rowErrors().get(`likes:${id}`) ?? '';
  }

  // ---------- Review authoring ----------

  startEdit(review: ReviewDto): void {
    if (!review.mine || this.reviewSaving()) return;
    this.editingReviewId.set(review.id);
    this.editBody = review.body;
    this.editScore = review.score;
    this.editWatchedOn = review.watchedOn;
    this.editRewatch = review.rewatch;
    this.reviewError.set('');
  }

  cancelEdit(): void {
    this.editingReviewId.set(null);
    this.reviewError.set('');
  }

  onEditBody(value: string): void {
    this.editBody = value;
  }

  onEditWatchedOn(value: string): void {
    this.editWatchedOn = value;
  }

  onEditRewatch(value: boolean): void {
    this.editRewatch = value;
  }

  onEditScore(value: string): void {
    this.editScore = value ? Number(value) : null;
  }

  canSaveReview(): boolean {
    const body = this.editBody.trim();
    return body.length > 0 && body.length <= MAX_REVIEW_BODY && !this.reviewSaving()
      && (!this.editWatchedOn || this.editWatchedOn <= this.todayMax);
  }

  saveReview(): void {
    const id = this.editingReviewId();
    const review = this.rows().find(row => row.id === id) as ReviewDto | undefined;
    if (id == null || !review || !this.canSaveReview()) return;
    const target = storedTarget(review);
    if (!target) {
      this.reviewError.set('This entry has no valid movie, show or episode target.');
      return;
    }
    const request: SaveReviewRequest = {
      mediaType: target.mediaType,
      tmdbId: target.tmdbId,
      seasonNumber: target.seasonNumber ?? null,
      episodeNumber: target.episodeNumber ?? null,
      body: this.editBody.trim(),
      score: this.editScore,
      watchedOn: this.editWatchedOn || null,
      rewatch: this.editRewatch,
    };
    this.reviewSaving.set(true);
    this.reviewError.set('');
    this.sub.add(this.reviewService.update(id, request).subscribe({
      next: () => {
        this.reviewSaving.set(false);
        this.cancelEdit();
        this.refreshAfterReviewMutation();
      },
      error: error => {
        this.reviewSaving.set(false);
        this.reviewError.set(describeError(error, 'Could not save your review.'));
      },
    }));
  }

  removeReview(review: ReviewDto): void {
    if (!review.mine || this.removingReviewId() != null || !window.confirm('Delete this review entry?')) return;
    this.removingReviewId.set(review.id);
    this.reviewErrors.update(current => {
      const next = new Map(current);
      next.delete(review.id);
      return next;
    });
    this.sub.add(this.reviewService.delete(review.id).subscribe({
      next: () => {
        this.removingReviewId.set(null);
        this.refreshAfterReviewMutation();
      },
      error: error => {
        this.removingReviewId.set(null);
        this.reviewErrors.update(current => new Map(current).set(
          review.id,
          describeError(error, 'Could not delete this review.'),
        ));
      },
    }));
  }

  // ---------- Loading and URL state ----------

  private readUrl(params: ParamMap): boolean {
    this.currentParams = Object.fromEntries(params.keys.map(key => [key, params.get(key) ?? '']));
    const requested = params.get('tab')?.toLowerCase();
    if (requested === 'watchlist') {
      void this.router.navigate(['/watchlist'], {
        queryParams: this.watchlistTabQuery(),
        replaceUrl: true,
      });
      return true;
    }
    const aliased = requested === 'favorites' ? 'likes'
      : requested === 'ratings' ? 'watched'
        : requested === 'overview' ? 'profile' : requested;
    this.tab = this.isEnabledTab(aliased) ? aliased : 'profile';
    this.page = positiveInteger(params.get('page'));
    const media = params.get('mediaType')?.toUpperCase() ?? '';
    this.mediaType = this.validMediaType(media) ? media as MediaItemType : 'ALL';
    const minimum = Number(params.get('minRating'));
    this.minRating = Number.isInteger(minimum) && minimum >= 1 && minimum <= 10 ? minimum : null;
    const sort = params.get('sortBy');
    this.sortBy = WATCHED_SORTS.includes(sort as WatchedSort) ? sort as WatchedSort : 'recent';
    this.sortOrder = params.get('sortOrder') === 'asc' ? 'asc' : 'desc';
    const year = Number(params.get('year'));
    this.year = Number.isInteger(year) && year >= 1000 && year <= 9999 ? year : null;
    const review = Number(params.get('review'));
    this.focusReviewId = Number.isInteger(review) && review > 0 ? review : null;
    if (this.focusReviewId != null) {
      this.expandedReviews.update(current => new Set(current).add(this.focusReviewId!));
    }
    return false;
  }

  private isEnabledTab(value: string | undefined): value is EnabledProfileTab {
    return value === 'profile' || value === 'watched' || value === 'diary'
      || value === 'reviews' || value === 'likes';
  }

  private validMediaType(value: string | undefined): boolean {
    return !!value && MEDIA_TYPES.includes(value.toUpperCase() as MediaItemType);
  }

  private updateQuery(changes: Record<string, string | null>, resetPage = false): void {
    const queryParams = { ...this.currentParams };
    for (const [key, value] of Object.entries(changes)) {
      if (value == null || value === '') delete queryParams[key];
      else queryParams[key] = value;
    }
    if (resetPage) delete queryParams['page'];
    if (this.tab === 'profile') delete queryParams['tab'];
    else queryParams['tab'] = this.tab;
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams,
      replaceUrl: true,
    });
  }

  private loadActiveTab(): void {
    const request = ++this.tabRequest;
    this.error.set('');
    this.rows.set([]);
    if (this.tab === 'profile') {
      this.loading.set(false);
      this.overviewGeneration++;
      this.loadOverview();
      return;
    }

    this.overviewGeneration++;
    this.loading.set(true);
    let request$: Observable<PagedResponseDto<ProfileRow>>;
    switch (this.tab) {
      case 'watched':
        request$ = this.watched.list(this.watchedParams()) as Observable<PagedResponseDto<ProfileRow>>;
        break;
      case 'diary':
        request$ = this.diary.list({
          page: this.page,
          year: this.year,
          mediaType: this.mediaType === 'ALL' ? null : this.mediaType,
        }) as Observable<PagedResponseDto<ProfileRow>>;
        break;
      case 'reviews':
        request$ = this.profile.myReviews(this.page) as Observable<PagedResponseDto<ProfileRow>>;
        break;
      case 'likes':
        request$ = this.profile.favorites(this.page) as Observable<PagedResponseDto<ProfileRow>>;
        break;
    }

    this.sub.add(request$.subscribe({
      next: response => {
        if (request !== this.tabRequest) return;
        const items = this.tab === 'reviews'
          ? response.items.filter(row => this.isReviewEntry(row, true))
          : response.items;
        this.rows.set(items);
        this.totalPages = Math.max(1, response.totalPages);
        this.totalResults = response.totalResults;
        this.page = response.page;
        this.loading.set(false);
        if (this.tab === 'watched') this.hydrateWatchedRows(items as WatchedEntryDto[]);
        if (this.tab === 'reviews' && this.focusReviewId != null) {
          this.expandedReviews.update(current => new Set(current).add(this.focusReviewId!));
          this.focusReview(this.focusReviewId);
        }
      },
      error: error => {
        if (request !== this.tabRequest) return;
        this.error.set(describeError(error, 'Could not load this profile section. Please try again.'));
        this.loading.set(false);
      },
    }));
  }

  private focusReview(id: number): void {
    if (typeof document === 'undefined') return;
    setTimeout(() => {
      const element = document.getElementById(`review-${id}`);
      if (!element) return;
      element.setAttribute('tabindex', '-1');
      if (typeof element.scrollIntoView === 'function') element.scrollIntoView({ block: 'center' });
      element.focus();
    });
  }

  private watchedParams(): WatchedListParams {
    return {
      page: this.page,
      mediaType: this.mediaType === 'ALL' ? undefined : this.mediaType,
      minRating: this.minRating ?? undefined,
      sortBy: this.sortBy,
      sortOrder: this.sortOrder,
    };
  }

  private hydrateWatchedRows(rows: WatchedEntryDto[]): void {
    const targets = rows.slice(0, PersonalService.batchLimit)
      .map(row => storedTarget(row))
      .filter((target): target is PersonalTarget => target !== null);
    this.sub.add(this.personal.hydrateMany(targets).subscribe({ error: () => undefined }));
  }

  private loadOverview(): void {
    const generation = this.overviewGeneration;
    this.loadOverviewWatched(generation);
    this.loadOverviewReviews(generation);
    this.loadOverviewWatchlist(generation);
    this.loadOverviewDiary(generation);
  }

  private loadOverviewWatched(generation: number): void {
    this.recentWatchedLoading.set(true);
    this.recentWatchedError.set('');
    this.sub.add(this.watched.list({ page: 1, sortBy: 'recent', sortOrder: 'desc' }).subscribe({
      next: response => {
        if (generation !== this.overviewGeneration) return;
        this.recentWatched.set([...response.items]
          .sort((left, right) => (right.watchedAt || right.watchedOn || '')
            .localeCompare(left.watchedAt || left.watchedOn || ''))
          .slice(0, 4));
        this.recentWatchedLoading.set(false);
      },
      error: error => {
        if (generation !== this.overviewGeneration) return;
        this.recentWatchedError.set(describeError(error, 'Could not load recent watched titles.'));
        this.recentWatchedLoading.set(false);
      },
    }));
  }

  private loadOverviewReviews(generation: number): void {
    this.recentReviewsLoading.set(true);
    this.recentReviewsError.set('');
    this.sub.add(this.profile.myReviews(1).subscribe({
      next: response => {
        if (generation !== this.overviewGeneration) return;
        this.recentReviews.set(response.items.filter(row => this.isReviewEntry(row, true)).slice(0, 3));
        this.recentReviewsLoading.set(false);
      },
      error: error => {
        if (generation !== this.overviewGeneration) return;
        this.recentReviewsError.set(describeError(error, 'Could not load recent reviews.'));
        this.recentReviewsLoading.set(false);
      },
    }));
  }

  private loadOverviewWatchlist(generation: number): void {
    this.watchlistPreviewLoading.set(true);
    this.watchlistPreviewError.set('');
    this.sub.add(this.profile.watchlist(1).subscribe({
      next: response => {
        if (generation !== this.overviewGeneration) return;
        this.watchlistPreview.set(response.items.slice(0, 4));
        this.watchlistPreviewLoading.set(false);
      },
      error: error => {
        if (generation !== this.overviewGeneration) return;
        this.watchlistPreviewError.set(describeError(error, 'Could not load your watchlist preview.'));
        this.watchlistPreviewLoading.set(false);
      },
    }));
  }

  private loadOverviewDiary(generation: number): void {
    this.diaryPreviewLoading.set(true);
    this.diaryPreviewError.set('');
    this.sub.add(this.diary.list({ page: 1 }).subscribe({
      next: response => {
        if (generation !== this.overviewGeneration) return;
        this.diaryPreview.set(response.items.slice(0, 5));
        this.diaryPreviewLoading.set(false);
      },
      error: error => {
        if (generation !== this.overviewGeneration) return;
        this.diaryPreviewError.set(describeError(error, 'Could not load your diary preview.'));
        this.diaryPreviewLoading.set(false);
      },
    }));
  }

  private refreshAfterMutation(): void {
    this.loadSummary();
    if (this.tab === 'profile') {
      this.overviewGeneration++;
      this.loadOverview();
    } else this.loadActiveTab();
  }

  private refreshAfterReviewMutation(): void {
    this.refreshAfterMutation();
    // Keep the diary preview/history fresh even when the author is on Reviews.
    // A later Diary visit still performs its own filtered page request.
    if (this.tab !== 'profile') this.loadOverviewDiary(this.overviewGeneration);
  }

  private removeRow(id: number, request: () => Observable<void>): void {
    const key = `likes:${id}`;
    if (this.removingRows().has(key)) return;
    this.removingRows.update(current => new Set(current).add(key));
    this.rowErrors.update(current => {
      const next = new Map(current);
      next.delete(key);
      return next;
    });
    this.sub.add(request().subscribe({
      next: () => {
        this.removingRows.update(current => {
          const next = new Set(current);
          next.delete(key);
          return next;
        });
        this.summary.update(current => current ? {
          ...current,
          likesCount: Math.max(0, current.likesCount - 1),
        } : current);
        this.favoriteService.loadCount();
        this.refreshAfterMutation();
      },
      error: error => {
        this.removingRows.update(current => {
          const next = new Set(current);
          next.delete(key);
          return next;
        });
        this.rowErrors.update(current => new Map(current).set(
          key,
          describeError(error, 'Could not remove this Like. Please try again.'),
        ));
      },
    }));
  }
}

function positiveInteger(value: string | null): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 1 ? parsed : 1;
}

function monthLabel(key: string): string {
  if (!/^\d{4}-\d{2}$/.test(key)) return 'Unknown date';
  const parsed = new Date(`${key}-01T00:00:00Z`);
  return Number.isNaN(parsed.getTime()) ? key : parsed.toLocaleDateString('en-US', {
    month: 'long', year: 'numeric', timeZone: 'UTC',
  });
}

function today(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}
