import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, catchError, forkJoin, map, of, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  EMPTY_PERSONAL_ROW_IDS,
  PersonalBatchItem,
  PersonalBatchResponse,
  PersonalRowIds,
  PersonalTarget,
  personalKey,
} from '../models/personal.models';
import { PersonalState } from '../models/watchlist.models';
import { PersonalResponseDto } from '../models/log.models';
import { WatchlistService } from '../watchlist/watchlist.service';
import { FavoriteService } from '../favorites/favorite.service';
import { RatingService } from '../ratings/rating.service';
import { WatchedService } from '../watched/watched.service';
import { AuthService } from '../auth/auth.service';

export const EMPTY_PERSONAL: PersonalState = {
  inWatchlist: false,
  favorite: false,
  rating: null,
  watched: false,
  logCount: 0,
};

export type PersonalHydrationStatus = 'unknown' | 'loading' | 'loaded' | 'error';

export interface PersonalSnapshot {
  personal: PersonalState;
  ids: PersonalRowIds;
  status: PersonalHydrationStatus;
  error: string;
}

export function normalizePersonal(personal: Partial<PersonalState> | null | undefined): PersonalState {
  return {
    inWatchlist: personal?.inWatchlist ?? false,
    favorite: personal?.favorite ?? false,
    rating: personal?.rating ?? null,
    watched: personal?.watched ?? false,
    logCount: personal?.logCount ?? 0,
  };
}

function normalizeIds(ids: Partial<PersonalRowIds> | null | undefined): PersonalRowIds {
  return {
    watchlistItemId: ids?.watchlistItemId ?? null,
    favoriteItemId: ids?.favoriteItemId ?? null,
    ratingId: ids?.ratingId ?? null,
  };
}

/** Authoritative keyed personal state shared by details, posters and episode rows. */
@Injectable({ providedIn: 'root' })
export class PersonalService {
  static readonly batchLimit = 50;

  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly watchlist = inject(WatchlistService);
  private readonly favorites = inject(FavoriteService);
  private readonly ratings = inject(RatingService);
  private readonly watched = inject(WatchedService);

  private readonly statesState = signal<ReadonlyMap<string, PersonalState>>(new Map());
  private readonly statusesState = signal<ReadonlyMap<string, PersonalHydrationStatus>>(new Map());
  private readonly errorsState = signal<ReadonlyMap<string, string>>(new Map());
  private readonly idsState = signal<ReadonlyMap<string, PersonalRowIds>>(new Map());
  private readonly versions = new Map<string, number>();
  private sessionGeneration = 0;

  readonly states = this.statesState.asReadonly();
  readonly hydrationStatuses = this.statusesState.asReadonly();

  get generation(): number {
    return this.sessionGeneration;
  }

  state(target: PersonalTarget): PersonalState | undefined {
    return this.statesState().get(personalKey(target));
  }

  /** Legacy fallback for embedded S4 responses. New poster actions use status() first. */
  value(target: PersonalTarget): PersonalState {
    return this.state(target) ?? { ...EMPTY_PERSONAL };
  }

  status(target: PersonalTarget): PersonalHydrationStatus {
    return this.statusesState().get(personalKey(target)) ?? 'unknown';
  }

  hydrationError(target: PersonalTarget): string {
    return this.errorsState().get(personalKey(target)) ?? '';
  }

  rowIds(target: PersonalTarget): PersonalRowIds {
    return this.idsState().get(personalKey(target)) ?? { ...EMPTY_PERSONAL_ROW_IDS };
  }

  capture(target: PersonalTarget): PersonalSnapshot {
    return {
      personal: { ...this.value(target) },
      ids: { ...this.rowIds(target) },
      status: this.status(target),
      error: this.hydrationError(target),
    };
  }

  /** Seeds every field, including explicit false and null values, preserving known row ids. */
  seed(target: PersonalTarget, personal: Partial<PersonalState> | null | undefined): void {
    const value = normalizePersonal(personal);
    const currentIds = this.rowIds(target);
    this.store(target, value, {
      watchlistItemId: value.inWatchlist ? currentIds.watchlistItemId : null,
      favoriteItemId: value.favorite ? currentIds.favoriteItemId : null,
      ratingId: value.rating != null ? currentIds.ratingId : null,
    }, this.status(target), this.hydrationError(target));
  }

  patch(target: PersonalTarget, patch: Partial<PersonalState>): void {
    this.seed(target, { ...this.value(target), ...patch });
  }

  /** Applies a mutation and any returned row ids as one authoritative store update. */
  update(
    target: PersonalTarget,
    patch: Partial<PersonalState>,
    ids: Partial<PersonalRowIds> = {},
  ): void {
    const value = normalizePersonal({ ...this.value(target), ...patch });
    const current = this.rowIds(target);
    this.store(target, value, normalizeIds({ ...current, ...ids }), this.status(target), '');
  }

  restore(target: PersonalTarget, snapshot: PersonalSnapshot): void {
    this.store(target, snapshot.personal, snapshot.ids, snapshot.status, snapshot.error);
  }

  applyResponse(response: PersonalResponseDto): void {
    this.seed(response.target, response.personal);
  }

  clear(target: PersonalTarget): void {
    const key = personalKey(target);
    this.seed(target, null);
    this.statesState.update(states => {
      const next = new Map(states);
      next.delete(key);
      return next;
    });
    this.statusesState.update(statuses => {
      const next = new Map(statuses);
      next.delete(key);
      return next;
    });
    this.errorsState.update(errors => {
      const next = new Map(errors);
      next.delete(key);
      return next;
    });
    this.idsState.update(ids => {
      const next = new Map(ids);
      next.delete(key);
      return next;
    });
  }

  /** Invalidates every late response belonging to the previous authenticated session. */
  reset(): void {
    this.sessionGeneration++;
    this.statesState.set(new Map());
    this.statusesState.set(new Map());
    this.errorsState.set(new Map());
    this.idsState.set(new Map());
    this.versions.clear();
  }

  /**
   * Eagerly hydrates a surface in bounded chunks. Cards never call this themselves.
   * Loaded/loading entries are deduplicated; failed entries can be retried explicitly.
   */
  hydrateMany(targets: readonly PersonalTarget[]): Observable<void> {
    if (!this.auth.isAuthenticated()) return of(undefined);

    const generation = this.sessionGeneration;
    const unique = new Map<string, PersonalTarget>();
    for (const target of targets) {
      if (!this.validTarget(target)) continue;
      const key = personalKey(target);
      if (!unique.has(key)) unique.set(key, { ...target });
    }

    const requested: Array<{ target: PersonalTarget; key: string; version: number }> = [];
    for (const [key, target] of unique) {
      const status = this.status(target);
      if (status === 'loaded' || status === 'loading') continue;
      this.statusesState.update(statuses => new Map(statuses).set(key, 'loading'));
      this.errorsState.update(errors => {
        const next = new Map(errors);
        next.delete(key);
        return next;
      });
      requested.push({ target, key, version: this.versions.get(key) ?? 0 });
    }

    if (requested.length === 0) return of(undefined);

    const chunks: Array<Array<{ target: PersonalTarget; key: string; version: number }>> = [];
    for (let index = 0; index < requested.length; index += PersonalService.batchLimit) {
      chunks.push(requested.slice(index, index + PersonalService.batchLimit));
    }

    return forkJoin(chunks.map(chunk => this.hydrateChunk(chunk, generation))).pipe(map(() => undefined));
  }

  /** Forces one target to be fetched again, invalidating any older in-flight read. */
  rehydrate(target: PersonalTarget): Observable<void> {
    const key = personalKey(target);
    this.versions.set(key, (this.versions.get(key) ?? 0) + 1);
    this.statusesState.update(statuses => new Map(statuses).set(key, 'unknown'));
    return this.hydrateMany([target]);
  }

  /** Lightweight single-target hydration retained only for the modal's title-change flow. */
  hydrate(target: PersonalTarget): Observable<PersonalResponseDto> {
    const generation = this.sessionGeneration;
    const params: Record<string, string> = {
      mediaType: target.mediaType,
      tmdbId: String(target.tmdbId),
    };
    if (target.seasonNumber != null) params['seasonNumber'] = String(target.seasonNumber);
    if (target.episodeNumber != null) params['episodeNumber'] = String(target.episodeNumber);
    return this.http.get<PersonalResponseDto>(`${environment.apiUrl}/personal`, { params }).pipe(
      tap(response => {
        if (generation === this.sessionGeneration) this.applyResponse(response);
      }),
    );
  }

  private hydrateChunk(
    chunk: Array<{ target: PersonalTarget; key: string; version: number }>,
    generation: number,
  ): Observable<void> {
    return this.http.post<PersonalBatchResponse>(`${environment.apiUrl}/personal/batch`, {
      targets: chunk.map(entry => ({
        mediaType: entry.target.mediaType,
        tmdbId: entry.target.tmdbId,
        seasonNumber: entry.target.seasonNumber ?? null,
        episodeNumber: entry.target.episodeNumber ?? null,
      })),
    }).pipe(
      tap(response => {
        if (generation !== this.sessionGeneration) return;
        const returned = new Set<string>();
        for (const item of response.items ?? []) {
          const key = personalKey(item.target);
          const original = chunk.find(entry => entry.key === key);
          if (!original || returned.has(key)) continue;
          returned.add(key);
          if ((this.versions.get(key) ?? 0) !== original.version) {
            this.markHydrationError(item.target, 'Personal state changed while loading. Please retry.');
            continue;
          }
          this.seedHydration(item);
        }
        for (const original of chunk) {
          if (returned.has(original.key)) continue;
          if ((this.versions.get(original.key) ?? 0) !== original.version) {
            this.markHydrationError(original.target, 'Personal state changed while loading. Please retry.');
            continue;
          }
          this.markHydrationError(original.target, 'The server returned incomplete personal state.');
        }
      }),
      catchError((error: unknown) => {
        if (generation === this.sessionGeneration) {
          for (const original of chunk) {
            if ((this.versions.get(original.key) ?? 0) !== original.version) {
              this.markHydrationError(original.target, 'Personal state changed while loading. Please retry.');
              continue;
            }
            this.markHydrationError(original.target, this.errorMessage(error));
          }
        }
        return of(undefined);
      }),
      map(() => undefined),
    );
  }

  private seedHydration(item: PersonalBatchItem): void {
    const ids = normalizeIds(item);
    this.store(item.target, normalizePersonal(item.personal), ids, 'loaded', '');
  }

  private markHydrationError(target: PersonalTarget, message: string): void {
    const key = personalKey(target);
    this.statusesState.update(statuses => new Map(statuses).set(key, 'error'));
    this.errorsState.update(errors => new Map(errors).set(key, message));
  }

  private store(
    target: PersonalTarget,
    personal: PersonalState,
    ids: PersonalRowIds,
    status: PersonalHydrationStatus,
    error: string,
  ): void {
    const key = personalKey(target);
    const normalizedIds = normalizeIds({
      watchlistItemId: personal.inWatchlist ? ids.watchlistItemId : null,
      favoriteItemId: personal.favorite ? ids.favoriteItemId : null,
      ratingId: personal.rating != null ? ids.ratingId : null,
    });
    this.statesState.update(states => new Map(states).set(key, { ...personal }));
    this.idsState.update(idsState => new Map(idsState).set(key, normalizedIds));
    this.statusesState.update(statuses => new Map(statuses).set(key, status));
    this.errorsState.update(errors => {
      const next = new Map(errors);
      if (error) next.set(key, error);
      else next.delete(key);
      return next;
    });
    this.versions.set(key, (this.versions.get(key) ?? 0) + 1);

    this.watchlist.seed(target, personal.inWatchlist, normalizedIds.watchlistItemId);
    this.favorites.seed(target, personal.favorite, normalizedIds.favoriteItemId);
    this.ratings.seed(target, personal.rating, normalizedIds.ratingId);
    this.watched.seed(target, personal.watched, personal.logCount);
  }

  private validTarget(target: PersonalTarget): boolean {
    if (!Number.isInteger(target.tmdbId) || target.tmdbId <= 0) return false;
    if (target.mediaType === 'EPISODE') {
      return Number.isInteger(target.seasonNumber) && (target.seasonNumber ?? -1) >= 0
        && Number.isInteger(target.episodeNumber) && (target.episodeNumber ?? 0) >= 1;
    }
    return (target.mediaType === 'MOVIE' || target.mediaType === 'TV')
      && target.seasonNumber == null && target.episodeNumber == null;
  }

  private errorMessage(error: unknown): string {
    const apiError = (error as { error?: { message?: string } })?.error;
    return apiError?.message ?? 'Could not load personal state. Please try again.';
  }
}
