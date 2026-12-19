import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, NavigationEnd, Router, RouterLink } from '@angular/router';
import { Subscription, filter, forkJoin, of } from 'rxjs';
import { KinoApiService } from '../../kino-api.service';
import { AuthService } from '../../core/auth/auth.service';
import { WatchedService } from '../../core/watched/watched.service';
import { PersonDetailsDto } from '../../core/models/person-details-dto';
import { PersonCreditDto, PersonCreditRoleDto } from '../../core/models/person-credit-dto';
import { MediaCardDto } from '../../core/models/media-card.dto';
import { SkeletonLoaderComponent } from '../../shared/components/skeleton-loader/skeleton-loader.component';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { MediaCardComponent } from '../../shared/media-card/media-card.component';

export type PersonRoleFilter = 'all' | 'actor' | 'director';
export type PersonMediaFilter = 'ALL' | 'MOVIE' | 'TV';
export type PersonSort = 'popularity' | 'releaseDate';
export type PersonProgressStatus = 'idle' | 'guest' | 'loading' | 'ready' | 'error';

/** Parse a bare ISO date (YYYY-MM-DD) as a local date, not UTC. */
function parseIsoDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}

function creditKey(credit: Pick<PersonCreditDto, 'mediaType' | 'id'>): string {
  return `${credit.mediaType}:${credit.id}`;
}

@Component({
  selector: 'app-person',
  standalone: true,
  imports: [RouterLink, SkeletonLoaderComponent, EmptyStateComponent, MediaCardComponent],
  templateUrl: './person.html',
  styleUrl: './person.css',
})
export class Person implements OnInit, OnDestroy {
  data?: PersonDetailsDto;
  loading = true;
  /** Public profile error only. Private progress has its own error channel. */
  error = '';
  biographyExpanded = false;

  roleFilter: PersonRoleFilter = 'all';
  mediaTypeFilter: PersonMediaFilter = 'ALL';
  sortBy: PersonSort = 'popularity';
  visibleLimit = 50;
  readonly showMoreIncrement = 50;

  progressLoading = false;
  progressLoaded = false;
  progressError = '';
  progressGuest = false;
  watchedKeys = new Set<string>();

  readonly shareMessage = signal('');
  readonly shareError = signal(false);
  readonly isAuthenticated: () => boolean;

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(KinoApiService);
  private readonly auth = inject(AuthService);
  private readonly watched = inject(WatchedService);
  private readonly sub = new Subscription();
  private detailsRequest?: Subscription;
  private progressRequest?: Subscription;
  private detailsGeneration = 0;
  private progressGeneration = 0;
  private loadedId: number | null = null;
  private routeStarted = false;
  private lastFilterKey = '';

  constructor() {
    this.isAuthenticated = this.auth.isAuthenticated;
  }

  ngOnInit(): void {
    // ActivatedRoute emits for both path and query changes. The NavigationEnd
    // fallback also supports lightweight route doubles and older router setups.
    // Every path into syncRoute is idempotent, so initial emissions cannot
    // duplicate the public details request.
    this.sub.add(this.router.events.pipe(filter(event => event instanceof NavigationEnd)).subscribe(() => {
      this.closeShareFeedback();
      this.syncRoute();
    }));
    this.sub.add(this.route.paramMap?.subscribe(() => this.syncRoute()));
    this.sub.add(this.route.queryParamMap?.subscribe(() => this.syncRoute()));
    this.sub.add(this.auth.sessionCleared?.subscribe(() => this.onSessionCleared()));
    this.sub.add(this.auth.sessionStarted?.subscribe(() => {
      if (this.data) this.loadProgress(true);
    }));
    this.syncRoute();
  }

  ngOnDestroy(): void {
    this.detailsGeneration++;
    this.progressGeneration++;
    this.detailsRequest?.unsubscribe();
    this.progressRequest?.unsubscribe();
    this.sub.unsubscribe();
  }

  get hasLongBiography(): boolean {
    const biography = this.data?.biography?.trim() ?? '';
    return biography.length > 600;
  }

  toggleBiography(): void {
    this.biographyExpanded = !this.biographyExpanded;
  }

  /** Alias retained for callers that use the shorter filter name. */
  get role(): PersonRoleFilter {
    return this.roleFilter;
  }

  set role(value: PersonRoleFilter) {
    this.roleFilter = value;
  }

  get mediaType(): PersonMediaFilter {
    return this.mediaTypeFilter;
  }

  set mediaType(value: PersonMediaFilter) {
    this.mediaTypeFilter = value;
  }

  get progressStatus(): PersonProgressStatus {
    if (this.progressError) return 'error';
    if (this.progressLoading) return 'loading';
    if (this.progressLoaded) return 'ready';
    if (this.progressGuest || !this.isAuthenticated()) return 'guest';
    return 'idle';
  }

  /** All unique credits before the active role/media filters are applied. */
  get uniqueCredits(): PersonCreditDto[] {
    const unique = new Map<string, PersonCreditDto>();
    for (const raw of this.data?.credits ?? []) {
      if (!raw || (raw.mediaType !== 'MOVIE' && raw.mediaType !== 'TV')
        || !Number.isInteger(raw.id) || raw.id <= 0) continue;
      const key = creditKey(raw);
      const roles = rolesFor(raw);
      const existing = unique.get(key);
      if (!existing) {
        unique.set(key, { ...raw, roles: [...roles] });
        continue;
      }

      // Be defensive with older/non-aggregated responses: merge roles before
      // filtering so a multi-role title is counted once and matches either role.
      existing.roles = mergeRoles(existing.roles, roles);
      existing.title = existing.title ?? raw.title;
      existing.posterUrl = existing.posterUrl ?? raw.posterUrl;
      existing.rating = existing.rating ?? raw.rating;
      existing.date = existing.date ?? raw.date;
      existing.character = existing.character ?? raw.character;
      existing.popularity = existing.popularity == null
        ? raw.popularity
        : raw.popularity == null ? existing.popularity : Math.max(existing.popularity, raw.popularity);
    }
    return [...unique.values()];
  }

  get filteredCredits(): PersonCreditDto[] {
    const filtered = this.uniqueCredits.filter(credit =>
      this.matchesRole(credit, this.roleFilter)
      && (this.mediaTypeFilter === 'ALL' || credit.mediaType === this.mediaTypeFilter));

    return filtered
      .map((credit, index) => ({ credit, index }))
      .sort((left, right) => {
        const comparison = this.sortBy === 'releaseDate'
          ? compareNullableStrings(left.credit.date, right.credit.date)
          : compareNullableNumbers(left.credit.popularity, right.credit.popularity);
        return comparison || compareCreditTies(left.credit, right.credit) || left.index - right.index;
      })
      .map(({ credit }) => credit);
  }

  get visibleCredits(): PersonCreditDto[] {
    return this.filteredCredits.slice(0, this.visibleLimit);
  }

  get filteredCount(): number {
    return this.filteredCredits.length;
  }

  get totalCreditCount(): number {
    return this.uniqueCredits.length;
  }

  get hasMoreCredits(): boolean {
    return this.visibleLimit < this.filteredCount;
  }

  get progressTotal(): number {
    return this.filteredCount;
  }

  get progressWatched(): number {
    if (!this.progressLoaded) return 0;
    return this.filteredCredits.reduce((count, credit) =>
      count + (this.watchedKeys.has(creditKey(credit)) ? 1 : 0), 0);
  }

  get progressPercent(): number {
    const total = this.progressTotal;
    return total === 0 ? 0 : Math.round(100 * this.progressWatched / total);
  }

  get progressText(): string {
    return `You've watched ${this.progressWatched} of ${this.progressTotal} · ${this.progressPercent}%`;
  }

  get progress() {
    return {
      watched: this.progressWatched,
      total: this.progressTotal,
      percent: this.progressPercent,
      status: this.progressStatus,
    };
  }

  get canonicalUrl(): string {
    const id = this.data?.id ?? this.loadedId;
    if (id == null || !Number.isInteger(id) || id <= 0) return '';
    const origin = typeof window === 'undefined' ? '' : window.location.origin;
    const params = new URLSearchParams();
    if (this.roleFilter !== 'all') params.set('role', this.roleFilter);
    if (this.mediaTypeFilter !== 'ALL') params.set('mediaType', this.mediaTypeFilter);
    if (this.sortBy !== 'popularity') params.set('sortBy', this.sortBy);
    const query = params.toString();
    return `${origin}/person/${id}${query ? `?${query}` : ''}`;
  }

  get shareUrl(): string {
    return this.canonicalUrl;
  }

  getShareUrl(): string {
    return this.canonicalUrl;
  }

  showMore(): void {
    this.visibleLimit += this.showMoreIncrement;
  }

  setFilter(filterName: 'role' | 'mediaType' | 'sortBy', value: string): void {
    if (filterName === 'role') this.roleFilter = parseRole(value);
    if (filterName === 'mediaType') this.mediaTypeFilter = parseMediaType(value);
    if (filterName === 'sortBy') this.sortBy = parseSort(value);
    this.visibleLimit = this.showMoreIncrement;
    this.lastFilterKey = this.filterKey();
    this.closeShareFeedback();

    const queryParams: Record<string, string | null> = {
      role: this.roleFilter === 'all' ? null : this.roleFilter,
      mediaType: this.mediaTypeFilter === 'ALL' ? null : this.mediaTypeFilter,
      sortBy: this.sortBy === 'popularity' ? null : this.sortBy,
    };
    if (typeof this.router.navigate === 'function') {
      void this.router.navigate([], {
        relativeTo: this.route,
        queryParams,
        queryParamsHandling: 'merge',
      });
    }
  }

  setRole(value: string): void {
    this.setFilter('role', value);
  }

  setMediaType(value: string): void {
    this.setFilter('mediaType', value);
  }

  setSortBy(value: string): void {
    this.setFilter('sortBy', value);
  }

  clearFilters(): void {
    this.roleFilter = 'all';
    this.mediaTypeFilter = 'ALL';
    this.sortBy = 'popularity';
    this.setFilter('role', 'all');
  }

  matchesRole(credit: PersonCreditDto, role: PersonRoleFilter = this.roleFilter): boolean {
    if (role === 'all') return true;
    const roles = rolesFor(credit);
    if (role === 'actor') return roles.some(entry => entry.type === 'CAST');
    return roles.some(entry => entry.type === 'CREW'
      && entry.job?.trim().toLowerCase() === 'director');
  }

  creditItem(credit: PersonCreditDto): MediaCardDto {
    return {
      id: credit.id,
      mediaType: credit.mediaType,
      title: credit.title ?? '',
      posterUrl: credit.posterUrl,
      rating: credit.rating,
      date: credit.date,
    };
  }

  creditSubtitle(credit: PersonCreditDto): string {
    const roles = rolesFor(credit);
    if (roles.length === 0) return credit.character ? `as ${credit.character}` : '';
    const labels: string[] = [];
    for (const role of roles) {
      const label = role.type === 'CAST'
        ? role.character ? `as ${role.character}` : 'Cast'
        : role.job?.trim() || role.department?.trim() || 'Crew';
      if (label && !labels.includes(label)) labels.push(label);
    }
    return labels.join(' · ');
  }

  watchedFor(credit: PersonCreditDto): boolean | null {
    // Unknown, loading, guest and failed states are deliberately not false.
    return this.progressLoaded ? this.watchedKeys.has(creditKey(credit)) : null;
  }

  trackCredit(_index: number, credit: PersonCreditDto): string {
    return creditKey(credit);
  }

  async share(): Promise<void> {
    this.closeShareFeedback();
    const url = this.canonicalUrl;
    try {
      if (!url || typeof navigator === 'undefined' || !navigator.clipboard) {
        throw new Error('Clipboard unavailable');
      }
      await navigator.clipboard.writeText(url);
      this.shareMessage.set('Link copied to clipboard');
    } catch {
      this.shareError.set(true);
      this.shareMessage.set('Could not copy the link. Please copy it from the address bar.');
    }
  }

  /** Load/retry public details. Query-only navigation never calls this fetch. */
  load(force = false): void {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    if (!force && this.routeStarted && Object.is(id, this.loadedId) && !this.error) {
      this.syncFilters();
      return;
    }
    this.routeStarted = true;
    this.loadedId = id;
    this.syncFilters();
    this.fetchDetails(id);
  }

  retryProgress(): void {
    this.loadProgress(true);
  }

  calculateAge(): number | null {
    if (!this.data?.birthday) return null;

    const birth = parseIsoDate(this.data.birthday);
    const end = this.data.deathday ? parseIsoDate(this.data.deathday) : new Date();
    if (Number.isNaN(birth.getTime()) || Number.isNaN(end.getTime())) return null;

    let age = end.getFullYear() - birth.getFullYear();
    const monthDiff = end.getMonth() - birth.getMonth();
    if (monthDiff < 0 || (monthDiff === 0 && end.getDate() < birth.getDate())) age--;
    return age >= 0 ? age : null;
  }

  getAgeLabel(): string {
    return this.data?.deathday ? 'Died at' : 'Age';
  }

  formatDate(dateStr: string | null): string {
    if (!dateStr) return '';
    const date = parseIsoDate(dateStr);
    if (Number.isNaN(date.getTime())) return dateStr;
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  }

  getCreditYear(date: string | null): string {
    return date && /^\d{4}/.test(date) ? date.slice(0, 4) : '';
  }

  getCreditLink(credit: Pick<PersonCreditDto, 'id' | 'mediaType'>): any[] {
    return credit.mediaType === 'MOVIE'
      ? ['/movies/details', credit.id]
      : ['/tv/details', credit.id];
  }

  private syncRoute(): void {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    const changed = !this.routeStarted || !Object.is(id, this.loadedId);
    const filtersChanged = this.syncFilters();
    if (filtersChanged) this.visibleLimit = this.showMoreIncrement;
    if (!changed) return;

    this.routeStarted = true;
    this.loadedId = id;
    this.biographyExpanded = false;
    this.fetchDetails(id);
  }

  private syncFilters(): boolean {
    const params = this.route.snapshot.queryParamMap;
    const nextRole = parseRole(params?.get('role') ?? 'all');
    const nextMedia = parseMediaType(params?.get('mediaType') ?? 'ALL');
    const nextSort = parseSort(params?.get('sortBy') ?? 'popularity');
    const nextKey = `${nextRole}|${nextMedia}|${nextSort}`;
    const changed = nextKey !== this.lastFilterKey;
    this.roleFilter = nextRole;
    this.mediaTypeFilter = nextMedia;
    this.sortBy = nextSort;
    this.lastFilterKey = nextKey;
    return changed;
  }

  private filterKey(): string {
    return `${this.roleFilter}|${this.mediaTypeFilter}|${this.sortBy}`;
  }

  private fetchDetails(id: number): void {
    const generation = ++this.detailsGeneration;
    this.detailsRequest?.unsubscribe();
    this.progressRequest?.unsubscribe();
    this.progressGeneration++;
    this.data = undefined;
    this.error = '';
    this.loading = true;
    this.biographyExpanded = false;
    this.visibleLimit = this.showMoreIncrement;
    this.resetProgress();
    this.closeShareFeedback();

    if (!Number.isInteger(id) || id <= 0) {
      this.error = 'Invalid ID';
      this.loading = false;
      return;
    }

    this.detailsRequest = this.api.personDetails(id).subscribe({
      next: response => {
        if (generation !== this.detailsGeneration || !Object.is(id, this.loadedId)) return;
        this.data = response;
        this.loading = false;
        this.error = '';
        this.loadProgress();
      },
      error: error => {
        if (generation !== this.detailsGeneration || !Object.is(id, this.loadedId)) return;
        console.error(error);
        this.error = 'Failed to load person details';
        this.loading = false;
        this.resetProgress();
      },
    });
    this.sub.add(this.detailsRequest);
  }

  private loadProgress(force = false): void {
    const id = this.loadedId;
    if (!this.data || id == null) return;
    if (!force && (this.progressLoading || this.progressLoaded)) return;

    const generation = ++this.progressGeneration;
    this.progressRequest?.unsubscribe();
    this.watchedKeys = new Set();
    this.progressLoaded = false;
    this.progressError = '';
    this.progressGuest = !this.isAuthenticated();
    if (this.progressGuest) {
      this.progressLoading = false;
      return;
    }

    this.progressLoading = true;
    // This is intentionally the FULL unique filmography, not filteredCredits:
    // filter changes reuse this one result and never issue private requests.
    const credits = this.uniqueCredits;
    const movieIds = credits.filter(credit => credit.mediaType === 'MOVIE').map(credit => credit.id);
    const tvIds = credits.filter(credit => credit.mediaType === 'TV').map(credit => credit.id);
    const movieCheck = movieIds.length
      ? this.watched.check('MOVIE', movieIds)
      : of({ mediaType: 'MOVIE' as const, watchedTmdbIds: [] });
    const tvCheck = tvIds.length
      ? this.watched.check('TV', tvIds)
      : of({ mediaType: 'TV' as const, watchedTmdbIds: [] });

    this.progressRequest = forkJoin({ movie: movieCheck, tv: tvCheck }).subscribe({
      next: ({ movie, tv }) => {
        if (!this.progressIsCurrent(generation, id)) return;
        this.watchedKeys = new Set([
          ...(movie?.watchedTmdbIds ?? []).map(tmdbId => `MOVIE:${tmdbId}`),
          ...(tv?.watchedTmdbIds ?? []).map(tmdbId => `TV:${tmdbId}`),
        ]);
        this.progressLoading = false;
        this.progressLoaded = true;
        this.progressGuest = false;
        this.progressError = '';
      },
      error: () => {
        if (!this.progressIsCurrent(generation, id)) return;
        this.progressLoading = false;
        this.progressLoaded = false;
        this.progressError = 'Failed to load watched progress';
      },
      complete: () => {
        // A service generation can suppress a stale emission. Do not leave a
        // current request spinning forever if that happens; retry is explicit.
        if (this.progressLoading && this.progressIsCurrent(generation, id)) {
          this.progressLoading = false;
          this.progressError = 'Failed to load watched progress';
        }
      },
    });
    this.sub.add(this.progressRequest);
  }

  private progressIsCurrent(generation: number, id: number | null): boolean {
    return generation === this.progressGeneration && Object.is(id, this.loadedId) && !!this.data;
  }

  private resetProgress(): void {
    this.progressLoading = false;
    this.progressLoaded = false;
    this.progressError = '';
    this.progressGuest = !this.isAuthenticated();
    this.watchedKeys = new Set();
  }

  private onSessionCleared(): void {
    this.progressGeneration++;
    this.progressRequest?.unsubscribe();
    this.resetProgress();
  }

  private closeShareFeedback(): void {
    this.shareMessage.set('');
    this.shareError.set(false);
  }
}

function rolesFor(credit: PersonCreditDto): PersonCreditRoleDto[] {
  // The fallback is only for responses produced before the roles field was
  // introduced. An explicitly empty roles array remains empty (not a cast hit).
  if (credit.roles == null) {
    return credit.character ? [{
      creditId: null,
      type: 'CAST',
      character: credit.character,
      department: null,
      job: null,
    }] : [];
  }
  return credit.roles;
}

function mergeRoles(
  left: PersonCreditRoleDto[],
  right: PersonCreditRoleDto[],
): PersonCreditRoleDto[] {
  const merged = [...left];
  for (const role of right) {
    const duplicate = merged.some(existing => existing.creditId != null
      && existing.creditId === role.creditId
      || existing.creditId == null && role.creditId == null
      && existing.type === role.type
      && existing.character === role.character
      && existing.department === role.department
      && existing.job === role.job);
    if (!duplicate) merged.push(role);
  }
  return merged;
}

/** Descending numeric comparison with null/NaN values always last. */
function compareNullableNumbers(left: number | null, right: number | null): number {
  const leftMissing = left == null || !Number.isFinite(left);
  const rightMissing = right == null || !Number.isFinite(right);
  if (leftMissing || rightMissing) {
    if (leftMissing && rightMissing) return 0;
    return leftMissing ? 1 : -1;
  }
  return right - left;
}

/** Descending ISO-date comparison with missing dates always last. */
function compareNullableStrings(left: string | null, right: string | null): number {
  const leftMissing = !left;
  const rightMissing = !right;
  if (leftMissing || rightMissing) {
    if (leftMissing && rightMissing) return 0;
    return leftMissing ? 1 : -1;
  }
  return right!.localeCompare(left!);
}

function compareCreditTies(left: PersonCreditDto, right: PersonCreditDto): number {
  const leftMissing = !left.title;
  const rightMissing = !right.title;
  if (leftMissing || rightMissing) {
    if (leftMissing !== rightMissing) return leftMissing ? 1 : -1;
  } else {
    const title = left.title!.localeCompare(right.title!);
    if (title) return title;
  }
  const media = left.mediaType.localeCompare(right.mediaType);
  return media || left.id - right.id;
}

function parseRole(value: string | null): PersonRoleFilter {
  return value === 'actor' || value === 'director' ? value : 'all';
}

function parseMediaType(value: string | null): PersonMediaFilter {
  return value === 'MOVIE' || value === 'TV' ? value : 'ALL';
}

function parseSort(value: string | null): PersonSort {
  return value === 'releaseDate' ? 'releaseDate' : 'popularity';
}
