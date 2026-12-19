import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { PagedResponseDto } from '../models/paged-response.dto';
import { MediaItemType, WatchlistEntryDto, WatchlistTarget, watchlistKey } from '../models/watchlist.models';
import { storedTarget } from '../models/stored-media.models';

export interface WatchlistAddResult {
  entry: WatchlistEntryDto;
  created: boolean;
}

/**
 * Holds which titles the signed-in user has saved, so every save button on a
 * page stays in sync without extra requests.
 */
@Injectable({ providedIn: 'root' })
export class WatchlistService {
  private readonly http = inject(HttpClient);

  private readonly savedKeysState = signal<ReadonlySet<string>>(new Set());
  private readonly itemIds = signal<ReadonlyMap<string, number>>(new Map());
  /** Saved total reported by GET /watchlist/count; null until fetched. */
  private readonly serverCount = signal<number | null>(null);

  /** Exposed so components can react to saved-state changes in templates. */
  readonly savedKeys = this.savedKeysState.asReadonly();

  /**
   * The user's real saved total. The local set only knows the titles this
   * session has seen, so it is only a fallback until the count is fetched.
   */
  readonly count = computed(() => this.serverCount() ?? this.savedKeysState().size);

  private readonly countInFlight = signal(false);
  private countGeneration = 0;
  private generation = 0;

  /** Whether the real saved total has been fetched (or is being fetched) this session. */
  readonly countLoaded = computed(() => this.serverCount() !== null || this.countInFlight());

  isSaved(target: WatchlistTarget): boolean {
    return this.savedKeysState().has(watchlistKey(target));
  }

  /** Seeds the state from a details response or a watchlist row list. */
  seed(target: WatchlistTarget, saved: boolean, itemId?: number | null): void {
    const key = watchlistKey(target);
    this.savedKeysState.update(keys => {
      const next = new Set(keys);
      if (saved) {
        next.add(key);
      } else {
        next.delete(key);
      }
      return next;
    });
    this.itemIds.update(ids => {
      const next = new Map(ids);
      if (saved && itemId != null) {
        next.set(key, itemId);
      } else if (!saved) {
        next.delete(key);
      }
      return next;
    });
  }

  /** Drops all local state, e.g. on sign-out. */
  reset(): void {
    this.generation++;
    this.countGeneration++;
    this.countInFlight.set(false);
    this.savedKeysState.set(new Set());
    this.itemIds.set(new Map());
    this.serverCount.set(null);
  }

  list(
    page = 1,
    itemType: MediaItemType | null = null,
    sortBy: 'added' | 'title' | 'releaseDate' | 'rating' = 'added',
    sortOrder: 'asc' | 'desc' = 'desc',
  ): Observable<PagedResponseDto<WatchlistEntryDto>> {
    const params: Record<string, string> = { page: String(page), sortBy, sortOrder };
    if (itemType) params['itemType'] = itemType;
    const generation = this.generation;
    return this.http
      .get<PagedResponseDto<WatchlistEntryDto>>(`${environment.apiUrl}/watchlist`, { params })
      .pipe(
        tap(response => {
          if (generation !== this.generation) return;
          // A page is not the full saved collection: never erase keys hydrated elsewhere.
          // Every listed row carries its id, so save buttons and removal keep working
          // on pages that never saved the title in this session.
          for (const entry of response.items) {
            this.seed(targetOf(entry), true, entry.id);
          }
          // Older pages shift when rows are removed, so a filtered list may never
          // return the real total. The count endpoint is cheap; ask it repeatedly.
          if (page === 1 && itemType) {
            this.loadCount();
          }
        }),
      );
  }

  /** Refresh the saved total shown in navigation. */
  loadCount(): void {
    const generation = ++this.countGeneration;
    this.countInFlight.set(true);
    this.http
      .get<{ count: number }>(`${environment.apiUrl}/watchlist/count`)
      .subscribe({
        next: ({ count }) => {
          if (generation !== this.countGeneration) return;
          this.serverCount.set(count);
          this.countInFlight.set(false);
        },
        error: () => {
          if (generation === this.countGeneration) this.countInFlight.set(false);
        },
      });
  }

  add(target: WatchlistTarget): Observable<WatchlistEntryDto> {
    return this.addDetailed(target).pipe(map(result => result.entry));
  }

  /** Preserves the API's 201-new / 200-existing distinction for idempotent add UI. */
  addDetailed(target: WatchlistTarget): Observable<WatchlistAddResult> {
    const body = {
      mediaType: target.mediaType,
      tmdbId: target.tmdbId,
      seasonNumber: target.seasonNumber ?? null,
      episodeNumber: target.episodeNumber ?? null,
    };
    const generation = this.generation;
    return this.http
      .put<WatchlistEntryDto>(`${environment.apiUrl}/watchlist`, body, { observe: 'response' })
      .pipe(
        map(response => {
          if (!response.body) throw new Error('Watchlist save returned no entry');
          return { entry: response.body, created: response.status === 201 };
        }),
        tap(result => {
          if (generation === this.generation) this.seed(target, true, result.entry.id);
        }),
      );
  }

  remove(target: WatchlistTarget): Observable<void> {
    const id = this.itemIds().get(watchlistKey(target));
    if (id == null) {
      return new Observable<void>(subscriber =>
        subscriber.error(new Error('Watchlist item id is unknown')),
      );
    }
    return this.removeById(id, target);
  }

  /** Removes a listed row whose id is already known (watchlist page). */
  removeById(id: number, target: WatchlistTarget): Observable<void> {
    const generation = this.generation;
    return this.http
      .delete<void>(`${environment.apiUrl}/watchlist/${id}`)
      .pipe(
        tap(() => {
          if (generation === this.generation) this.seed(target, false);
        }),
        map(() => undefined),
      );
  }
}

/** The save target a stored row represents, using TMDB identity and episode coordinates. */
export function targetOf(entry: WatchlistEntryDto): WatchlistTarget {
  const target = storedTarget(entry);
  if (!target) throw new Error('Watchlist row has no valid personal target');
  return target;
}
