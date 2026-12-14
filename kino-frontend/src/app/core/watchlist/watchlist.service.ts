import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { PagedResponseDto } from '../models/paged-response.dto';
import { MediaItemType, WatchlistEntryDto, WatchlistTarget, watchlistKey } from '../models/watchlist.models';

/**
 * Holds which titles the signed-in user has saved, so every save button on a
 * page stays in sync without extra requests.
 */
@Injectable({ providedIn: 'root' })
export class WatchlistService {
  private readonly http = inject(HttpClient);

  private readonly savedKeysState = signal<ReadonlySet<string>>(new Set());
  private readonly itemIds = signal<ReadonlyMap<string, number>>(new Map());

  /** Exposed so components can react to saved-state changes in templates. */
  readonly savedKeys = this.savedKeysState.asReadonly();

  readonly count = computed(() => this.savedKeysState().size);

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
    this.savedKeysState.set(new Set());
    this.itemIds.set(new Map());
  }

  list(
    page = 1,
    itemType: MediaItemType | null = null,
    sortBy: 'added' | 'title' | 'releaseDate' | 'rating' = 'added',
    sortOrder: 'asc' | 'desc' = 'desc',
  ): Observable<PagedResponseDto<WatchlistEntryDto>> {
    const params: Record<string, string> = { page: String(page), sortBy, sortOrder };
    if (itemType) params['itemType'] = itemType;
    return this.http
      .get<PagedResponseDto<WatchlistEntryDto>>(`${environment.apiUrl}/watchlist`, { params })
      .pipe(
        tap(response => {
          if (page === 1 && !itemType) {
            // A full first page is a good enough seed for button state elsewhere.
            this.savedKeysState.set(new Set(response.items.map(entry => watchlistKey(targetOf(entry)))));
          }
        }),
      );
  }

  add(target: WatchlistTarget): Observable<WatchlistEntryDto> {
    const body = {
      mediaType: target.mediaType,
      tmdbId: target.tmdbId,
      seasonNumber: target.seasonNumber ?? null,
      episodeNumber: target.episodeNumber ?? null,
    };
    return this.http
      .put<WatchlistEntryDto>(`${environment.apiUrl}/watchlist`, body)
      .pipe(tap(entry => this.seed(target, true, entry.id)));
  }

  remove(target: WatchlistTarget): Observable<void> {
    const id = this.itemIds().get(watchlistKey(target));
    if (id == null) {
      return new Observable<void>(subscriber =>
        subscriber.error(new Error('Watchlist item id is unknown')),
      );
    }
    return this.http
      .delete<void>(`${environment.apiUrl}/watchlist/${id}`)
      .pipe(
        tap(() => this.seed(target, false)),
        map(() => undefined),
      );
  }
}

/** The save target a stored row represents (episodes point at their show id). */
export function targetOf(entry: WatchlistEntryDto): WatchlistTarget {
  return entry.itemType === 'EPISODE'
    ? { mediaType: 'EPISODE', tmdbId: entry.detailId, seasonNumber: entry.seasonNumber, episodeNumber: entry.episodeNumber }
    : { mediaType: entry.itemType, tmdbId: entry.tmdbId };
}
