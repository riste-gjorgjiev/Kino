import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { PagedResponseDto } from '../models/paged-response.dto';
import { PersonalTarget, personalKey } from '../models/personal.models';
import { PersonalResponseDto } from '../models/log.models';
import { WatchedEntryDto, WatchedListParams, WatchedState } from '../models/watched.models';
import { targetBody } from '../favorites/favorite.service';
import { WatchlistService } from '../watchlist/watchlist.service';

/** Keyed watched markers and log totals. Removing a marker never removes history. */
@Injectable({ providedIn: 'root' })
export class WatchedService {
  private readonly http = inject(HttpClient);
  private readonly watchlist = inject(WatchlistService);
  private generation = 0;
  private readonly statesState = signal<ReadonlyMap<string, WatchedState>>(new Map());

  readonly states = this.statesState.asReadonly();

  state(target: PersonalTarget): WatchedState | undefined {
    return this.statesState().get(personalKey(target));
  }

  isWatched(target: PersonalTarget): boolean {
    return this.state(target)?.watched ?? false;
  }

  logCount(target: PersonalTarget): number {
    return this.state(target)?.logCount ?? 0;
  }

  seed(target: PersonalTarget, watched: boolean, logCount = this.logCount(target)): void {
    const key = personalKey(target);
    this.statesState.update(states => {
      const next = new Map(states);
      next.set(key, { watched, logCount: Math.max(0, logCount) });
      return next;
    });
  }

  reset(): void {
    this.generation++;
    this.statesState.set(new Map());
  }

  /** Idempotently marks the current target watched, removing it from the watchlist by default. */
  mark(target: PersonalTarget, removeFromWatchlist = true): Observable<PersonalResponseDto> {
    const generation = this.generation;
    return this.http.put<PersonalResponseDto>(`${environment.apiUrl}/watched`, {
      ...targetBody(target),
      removeFromWatchlist,
    }).pipe(
      tap(response => {
        if (generation !== this.generation) return;
        this.seed(response.target, response.personal.watched, response.personal.logCount);
        this.watchlist.seed(response.target, response.personal.inWatchlist);
        if (!response.personal.inWatchlist) this.watchlist.loadCount();
      }),
    );
  }

  /** Removes only the current marker; logCount and diary history are deliberately preserved. */
  unmark(target: PersonalTarget): Observable<void> {
    const params: Record<string, string> = {};
    if (target.seasonNumber != null) params['seasonNumber'] = String(target.seasonNumber);
    if (target.episodeNumber != null) params['episodeNumber'] = String(target.episodeNumber);
    const generation = this.generation;
    return this.http.delete<void>(
      `${environment.apiUrl}/watched/${target.mediaType}/${target.tmdbId}`,
      { params },
    ).pipe(
      tap(() => {
        if (generation === this.generation) this.seed(target, false, this.logCount(target));
      }),
      map(() => undefined),
    );
  }

  /** Paged history (20 rows server-side). No profile page is introduced in S4. */
  list(params: WatchedListParams = {}): Observable<PagedResponseDto<WatchedEntryDto>> {
    const query: Record<string, string> = { page: String(params.page ?? 1) };
    if (params.mediaType) query['mediaType'] = params.mediaType;
    if (params.minRating != null) query['minRating'] = String(params.minRating);
    if (params.decade != null) query['decade'] = String(params.decade);
    if (params.sortBy) query['sortBy'] = params.sortBy;
    if (params.sortOrder) query['sortOrder'] = params.sortOrder;
    return this.http.get<PagedResponseDto<WatchedEntryDto>>(`${environment.apiUrl}/watched`, { params: query });
  }
}
