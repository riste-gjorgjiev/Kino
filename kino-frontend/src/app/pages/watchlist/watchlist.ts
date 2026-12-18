import { NgClass } from '@angular/common';
import { Component, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, ParamMap, Router, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { WatchlistService, targetOf } from '../../core/watchlist/watchlist.service';
import { describeError } from '../../core/forms/describe-error';
import {
  MediaItemType,
  WatchlistEntryDto,
} from '../../core/models/watchlist.models';
import { SkeletonLoaderComponent } from '../../shared/components/skeleton-loader/skeleton-loader.component';
import { WatchlistCardComponent } from '../../shared/watchlist-card/watchlist-card.component';

type TypeFilter = MediaItemType | 'ALL';
type SortBy = 'added' | 'title' | 'releaseDate' | 'rating';
type SortOrder = 'asc' | 'desc';

interface TypeTab {
  value: TypeFilter;
  label: string;
}

const TYPE_TABS: TypeTab[] = [
  { value: 'ALL', label: 'All' },
  { value: 'MOVIE', label: 'Movies' },
  { value: 'TV', label: 'TV' },
  { value: 'EPISODE', label: 'Episodes' },
];

const SORT_OPTIONS: { value: SortBy; label: string }[] = [
  { value: 'added', label: 'Recently added' },
  { value: 'title', label: 'Title' },
  { value: 'releaseDate', label: 'Release date' },
  { value: 'rating', label: 'Rating' },
];

const SORTS: SortBy[] = ['added', 'title', 'releaseDate', 'rating'];

/**
 * The user's saved titles. Type, sorting and page live in the URL, like the
 * list and search pages, so the view can be linked and refreshed.
 */
@Component({
  selector: 'app-watchlist',
  standalone: true,
  imports: [NgClass, FormsModule, RouterLink, SkeletonLoaderComponent, WatchlistCardComponent],
  templateUrl: './watchlist.html',
  styleUrl: './watchlist.css',
})
export class Watchlist implements OnInit, OnDestroy {
  readonly typeTabs = TYPE_TABS;
  readonly sortOptions = SORT_OPTIONS;

  items: WatchlistEntryDto[] = [];
  type: TypeFilter = 'ALL';
  sortBy: SortBy = 'added';
  sortOrder: SortOrder = 'desc';
  page = 1;
  totalPages = 1;
  totalResults = 0;

  error = '';
  /** Id of the row currently being removed. */
  removingId: number | null = null;
  /** Per-row error messages, keyed by row id. */
  rowErrors = new Map<number, string>();

  /**
   * Each load gets the next sequence number. A response only touches the view if
   * its request is still the latest, so a removal-triggered reload can invalidate
   * an older in-flight request without it overwriting newer state.
   */
  private loadSequence = 0;

  private sub = new Subscription();

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private watchlist: WatchlistService,
  ) {}

  /** True until the first response arrives. */
  loading = true;

  ngOnInit(): void {
    this.sub.add(
      this.route.queryParamMap.subscribe(params => {
        this.readFromUrl(params);
        this.load();
      }),
    );
  }

  ngOnDestroy(): void {
    this.sub.unsubscribe();
  }

  setType(type: TypeFilter): void {
    if (type === this.type) return;
    this.navigate({ type, page: 1 });
  }

  setSortBy(sortBy: SortBy): void {
    if (sortBy === this.sortBy) return;
    // "Recently added" reads best newest-first; the other fields read best A→Z / low→high.
    const sortOrder: SortOrder = sortBy === 'added' ? 'desc' : 'asc';
    this.navigate({ sortBy, sortOrder, page: 1 });
  }

  setSortOrder(sortOrder: SortOrder): void {
    if (sortOrder === this.sortOrder) return;
    this.navigate({ sortOrder, page: 1 });
  }

  prev(): void {
    if (this.page > 1) this.navigate({ page: this.page - 1 });
  }

  next(): void {
    if (this.page < this.totalPages) this.navigate({ page: this.page + 1 });
  }

  remove(entry: WatchlistEntryDto): void {
    if (this.removingId !== null) return;

    this.removingId = entry.id;
    this.rowErrors.delete(entry.id);

    this.watchlist.removeById(entry.id, targetOf(entry)).subscribe({
      next: () => {
        this.removingId = null;
        this.watchlist.loadCount();
        // Rows shift after a removal: reload in place. Navigating to the same URL is a
        // no-op in the router, so it would never refresh the grid.
        this.load();
      },
      error: (error: unknown) => {
        this.removingId = null;
        this.rowErrors.set(entry.id, describeError(error, 'Could not remove this title. Please try again.'));
      },
    });
  }

  load(): void {
    const sequence = ++this.loadSequence;
    this.loading = true;
    this.error = '';

    this.watchlist.list(this.page, this.type === 'ALL' ? null : this.type, this.sortBy, this.sortOrder).subscribe({
      next: res => {
        if (sequence !== this.loadSequence) return;

        // An emptied last page has nothing to show: step back to the new last page.
        if (res.items.length === 0 && res.totalPages > 0 && this.page > res.totalPages) {
          this.navigate({ page: res.totalPages });
          return;
        }
        this.items = res.items;
        this.page = res.page;
        this.totalPages = Math.max(res.totalPages, 1);
        this.totalResults = res.totalResults;
        this.loading = false;
      },
      error: (err: unknown) => {
        if (sequence !== this.loadSequence) return;

        this.error = describeError(err, 'Failed to load your watchlist. Please try again.');
        this.loading = false;
      },
    });
  }

  retry(): void {
    this.load();
  }

  private readFromUrl(params: ParamMap): void {
    const type = params.get('type')?.toUpperCase();
    this.type = type === 'MOVIE' || type === 'TV' || type === 'EPISODE' ? type : 'ALL';

    const sortBy = params.get('sortBy');
    this.sortBy = SORTS.includes(sortBy as SortBy) ? (sortBy as SortBy) : 'added';

    this.sortOrder = params.get('sortOrder') === 'asc' ? 'asc' : 'desc';

    const page = Number(params.get('page'));
    this.page = Number.isInteger(page) && page >= 1 ? page : 1;
  }

  private navigate(change: Partial<{ type: TypeFilter; sortBy: SortBy; sortOrder: SortOrder; page: number }>): void {
    const type = change.type ?? this.type;
    const sortBy = change.sortBy ?? this.sortBy;
    const sortOrder = change.sortOrder ?? this.sortOrder;
    const page = change.page ?? this.page;

    const queryParams: Record<string, string> = {};
    if (type !== 'ALL') queryParams['type'] = type;
    if (sortBy !== 'added') queryParams['sortBy'] = sortBy;
    if (sortOrder !== 'desc') queryParams['sortOrder'] = sortOrder;
    if (page !== 1) queryParams['page'] = String(page);

    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams,
      replaceUrl: true,
    });
  }
}
