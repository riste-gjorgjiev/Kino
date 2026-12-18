import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { NgClass } from '@angular/common';
import { ActivatedRoute, ParamMap, Router, RouterLink } from '@angular/router';
import { Observable, Subscription } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { ProfileService } from '../../core/profile/profile.service';
import { describeError } from '../../core/forms/describe-error';
import { ProfileSummaryDto, ProfileTab } from '../../core/models/profile.models';
import { toStars } from '../../core/models/personal.models';
import { WatchlistEntryDto } from '../../core/models/watchlist.models';
import { FavoriteEntryDto, RatingEntryDto } from '../../core/models/personal.models';
import { ReviewDto } from '../../core/models/review.models';
import { WatchlistService, targetOf } from '../../core/watchlist/watchlist.service';
import { FavoriteService, targetOfEntry } from '../../core/favorites/favorite.service';
import { WatchlistCardComponent } from '../../shared/watchlist-card/watchlist-card.component';
import { SkeletonLoaderComponent } from '../../shared/components/skeleton-loader/skeleton-loader.component';

interface TabDef {
  value: ProfileTab;
  label: string;
}

const TABS: TabDef[] = [
  { value: 'watchlist', label: 'Watchlist' },
  { value: 'favorites', label: 'Favorites' },
  { value: 'ratings', label: 'Ratings' },
  { value: 'reviews', label: 'Reviews' },
];

type Row = WatchlistEntryDto | FavoriteEntryDto | RatingEntryDto | ReviewDto;

/**
 * The signed-in user's private activity page: counts in the header and four tabs
 * (watchlist, favorites, ratings, reviews), each paged from its own endpoint. The
 * active tab lives in the URL so it can be linked.
 */
@Component({
  selector: 'app-profile',
  imports: [NgClass, RouterLink, WatchlistCardComponent, SkeletonLoaderComponent],
  templateUrl: './profile.html',
  styleUrl: './profile.css',
})
export class Profile implements OnInit, OnDestroy {
  private readonly auth = inject(AuthService);
  private readonly profile = inject(ProfileService);
  private readonly watchlistService = inject(WatchlistService);
  private readonly favoriteService = inject(FavoriteService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly user = this.auth.user;
  readonly tabs = TABS;
  readonly stars = [1, 2, 3, 4, 5];

  readonly summary = signal<ProfileSummaryDto | null>(null);
  readonly summaryError = signal('');

  tab: ProfileTab = 'watchlist';
  rows = signal<Row[]>([]);
  page = 1;
  totalPages = 1;
  loading = signal(true);
  error = signal('');

  private readonly removingRows = signal<ReadonlySet<string>>(new Set());
  private readonly rowErrors = signal<ReadonlyMap<string, string>>(new Map());
  private sub = new Subscription();

  ngOnInit(): void {
    this.loadSummary();
    this.sub.add(
      this.route.queryParamMap.subscribe(params => {
        this.readUrl(params);
        this.loadTab();
      }),
    );
  }

  ngOnDestroy(): void {
    this.sub.unsubscribe();
  }

  /** Public count for a tab, from the summary. */
  tabCount(tab: ProfileTab): number | null {
    const summary = this.summary();
    if (!summary) return null;
    switch (tab) {
      case 'watchlist': return summary.watchlistCount;
      case 'favorites': return summary.favoriteCount;
      case 'ratings': return summary.ratingCount;
      case 'reviews': return summary.reviewCount;
    }
  }

  setTab(tab: ProfileTab): void {
    if (tab === this.tab) return;
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: tab === 'watchlist' ? {} : { tab },
      replaceUrl: true,
    });
  }

  prev(): void {
    if (this.page > 1) this.goToPage(this.page - 1);
  }

  next(): void {
    if (this.page < this.totalPages) this.goToPage(this.page + 1);
  }

  starFill(score: number | null, star: number): string {
    const filled = Math.min(1, Math.max(0, toStars(score) - (star - 1)));
    return `${filled * 100}%`;
  }

  starsLabel(score: number | null): string {
    return `${toStars(score)} / 5`;
  }

  isActive(tab: ProfileTab): boolean {
    return tab === this.tab;
  }

  isRemoving(tab: ProfileTab, id: number): boolean {
    return this.removingRows().has(this.rowKey(tab, id));
  }

  rowError(tab: ProfileTab, id: number): string {
    return this.rowErrors().get(this.rowKey(tab, id)) ?? '';
  }

  removeWatchlist(entry: WatchlistEntryDto): void {
    const target = targetOf(entry);
    this.watchlistService.seed(target, true, entry.id);
    this.removeRow('watchlist', entry.id, () =>
      this.watchlistService.removeById(entry.id, target),
    );
  }

  removeFavorite(entry: FavoriteEntryDto): void {
    const target = targetOfEntry(entry);
    // The profile list already has the id, so removal need not fetch every favorite.
    this.favoriteService.seed(target, true, entry.id);
    this.removeRow('favorites', entry.id, () => this.favoriteService.remove(target));
  }

  linkOf(row: Row): unknown[] {
    return row.mediaType === 'MOVIE'
      ? ['/movies/details', row.detailId]
      : ['/tv/details', row.detailId];
  }

  yearOf(row: Row): string {
    const date = 'releaseDate' in row ? row.releaseDate : null;
    return date ? date.slice(0, 4) : '—';
  }

  titleOf(row: Row): string {
    return 'title' in row ? row.title : '';
  }

  scoreOf(row: Row): number | null {
    if ('score' in row) return row.score;
    return null;
  }

  bodyOf(row: Row): string {
    return 'body' in row ? row.body : '';
  }

  watchedOnOf(row: Row): string {
    return 'watchedOn' in row ? row.watchedOn : '';
  }

  isRewatch(row: Row): boolean {
    return 'rewatch' in row && row.rewatch;
  }

  retry(): void {
    this.loadTab();
  }

  private rowKey(tab: ProfileTab, id: number): string {
    return `${tab}:${id}`;
  }

  private setRemoving(key: string, removing: boolean): void {
    this.removingRows.update(current => {
      const next = new Set(current);
      if (removing) next.add(key);
      else next.delete(key);
      return next;
    });
  }

  private removeRow(
    tab: 'watchlist' | 'favorites',
    id: number,
    request: () => Observable<void>,
  ): void {
    const key = this.rowKey(tab, id);
    if (this.removingRows().has(key)) return;

    this.setRemoving(key, true);
    this.rowErrors.update(current => {
      const next = new Map(current);
      next.delete(key);
      return next;
    });

    this.sub.add(request().subscribe({
      next: () => {
        this.setRemoving(key, false);
        this.decrementSummary(tab);
        if (tab === 'watchlist') this.watchlistService.loadCount();
        else this.favoriteService.loadCount();
        // Reload in place because rows shift after a removal; same-URL navigation is a no-op.
        if (this.tab === tab) this.loadTab();
      },
      error: (err: unknown) => {
        this.setRemoving(key, false);
        const fallback = tab === 'watchlist'
          ? 'Could not remove this title from your watchlist. Please try again.'
          : 'Could not remove this title from your favorites. Please try again.';
        this.rowErrors.update(current => {
          const next = new Map(current);
          next.set(key, describeError(err, fallback));
          return next;
        });
      },
    }));
  }

  private decrementSummary(tab: 'watchlist' | 'favorites'): void {
    this.summary.update(current => {
      if (!current) return current;
      return tab === 'watchlist'
        ? { ...current, watchlistCount: Math.max(0, current.watchlistCount - 1) }
        : { ...current, favoriteCount: Math.max(0, current.favoriteCount - 1) };
    });
  }

  private goToPage(page: number): void {
    const queryParams: Record<string, string> = { page: String(page) };
    if (this.tab !== 'watchlist') queryParams['tab'] = this.tab;
    void this.router.navigate([], { relativeTo: this.route, queryParams, replaceUrl: true });
  }

  private loadSummary(): void {
    this.summaryError.set('');
    this.profile.summary().subscribe({
      next: summary => this.summary.set(summary),
      error: err => this.summaryError.set(describeError(err, 'Could not load your stats.')),
    });
  }

  private readUrl(params: ParamMap): void {
    const tab = params.get('tab');
    this.tab = tab === 'favorites' || tab === 'ratings' || tab === 'reviews' ? tab : 'watchlist';
    const page = Number(params.get('page'));
    this.page = Number.isInteger(page) && page >= 1 ? page : 1;
  }

  private loadTab(): void {
    this.loading.set(true);
    this.error.set('');

    const onNext = (res: { page: number; totalPages: number; items: Row[] }) => {
      this.rows.set(res.items);
      this.totalPages = Math.max(res.totalPages, 1);
      this.page = res.page;
      this.loading.set(false);
    };
    const onError = (err: unknown) => {
      this.error.set(describeError(err, 'Could not load your activity. Please try again.'));
      this.loading.set(false);
    };

    switch (this.tab) {
      case 'watchlist':
        this.profile.watchlist(this.page).subscribe({ next: onNext, error: onError });
        return;
      case 'favorites':
        this.profile.favorites(this.page).subscribe({ next: onNext, error: onError });
        return;
      case 'ratings':
        this.profile.ratings(this.page).subscribe({ next: onNext, error: onError });
        return;
      case 'reviews':
        this.profile.myReviews(this.page).subscribe({ next: onNext, error: onError });
    }
  }
}
