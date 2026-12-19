import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import {
  Observable,
  defer,
  filter,
  forkJoin,
  from,
  map,
  of,
  concatMap,
  tap,
  takeWhile,
  toArray,
} from 'rxjs';
import { environment } from '../../../environments/environment';
import { PagedResponseDto } from '../models/paged-response.dto';
import { PersonalTarget, personalKey } from '../models/personal.models';
import { PersonalResponseDto } from '../models/log.models';
import {
  WatchedCheckMediaType,
  WatchedCheckRequest,
  WatchedCheckResponse,
  WatchedEntryDto,
  WatchedListParams,
  WatchedState,
} from '../models/watched.models';
import { targetBody } from '../favorites/favorite.service';
import { WatchlistService } from '../watchlist/watchlist.service';
import { AuthService } from '../auth/auth.service';

/** Keyed watched markers and log totals. Removing a marker never removes history. */
@Injectable({ providedIn: 'root' })
export class WatchedService {
  static readonly checkChunkSize = 500;

  private readonly http = inject(HttpClient);
  private readonly watchlist = inject(WatchlistService);
  private readonly auth = inject(AuthService);
  private generation = 0;
  private checkSessionGeneration = 0;
  private readonly checkVersions = new Map<WatchedCheckMediaType, number>();
  private readonly statesState = signal<ReadonlyMap<string, WatchedState>>(new Map());

  readonly states = this.statesState.asReadonly();

  constructor() {
    // A check is user-scoped even though it is a POST. Clearing a session
    // invalidates local markers; a new/rotated session invalidates only checks,
    // preserving the valid keyed S6 state while stale responses are suppressed.
    this.auth.sessionCleared?.subscribe(() => this.reset());
    this.auth.sessionStarted?.subscribe(() => this.invalidateChecks());
  }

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
    this.invalidateChecks();
    this.statesState.set(new Map());
  }

  private invalidateChecks(): void {
    this.checkSessionGeneration++;
    this.checkVersions.clear();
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

  /** Paged current watched markers (not full diary history). */
  list(params: WatchedListParams = {}): Observable<PagedResponseDto<WatchedEntryDto>> {
    const query: Record<string, string> = { page: String(params.page ?? 1) };
    if (params.mediaType) query['mediaType'] = params.mediaType;
    if (params.minRating != null) query['minRating'] = String(params.minRating);
    if (params.decade != null) query['decade'] = String(params.decade);
    if (params.sortBy) query['sortBy'] = params.sortBy;
    if (params.sortOrder) query['sortOrder'] = params.sortOrder;
    return this.http.get<PagedResponseDto<WatchedEntryDto>>(`${environment.apiUrl}/watched`, { params: query });
  }

  /**
   * Checks current parent MOVIE/TV markers in bounded, sequential chunks.
   *
   * The returned observable is cold: authentication and the request generation
   * are captured when it is subscribed, not when this method is called. Invalid
   * and duplicate ids never reach the API. A guest receives an empty result
   * without creating an HTTP request. Late responses from an older session or
   * an older check for the same media type are not emitted.
   */
  check(request: WatchedCheckRequest): Observable<WatchedCheckResponse>;
  check(mediaType: WatchedCheckMediaType, tmdbIds: readonly number[]): Observable<WatchedCheckResponse>;
  check(
    mediaTypeOrRequest: WatchedCheckMediaType | WatchedCheckRequest,
    requestedIds: readonly number[] = [],
  ): Observable<WatchedCheckResponse> {
    const mediaType = typeof mediaTypeOrRequest === 'string'
      ? mediaTypeOrRequest
      : mediaTypeOrRequest.mediaType;
    const tmdbIds = typeof mediaTypeOrRequest === 'string'
      ? requestedIds
      : mediaTypeOrRequest.tmdbIds;
    return defer(() => {
      const generation = this.generation;
      const checkSession = this.checkSessionGeneration;
      const sessionToken = this.auth.accessToken?.() ?? null;
      const version = (this.checkVersions.get(mediaType) ?? 0) + 1;
      this.checkVersions.set(mediaType, version);
      const ids = uniquePositiveIds(tmdbIds);
      const empty = { mediaType, watchedTmdbIds: [] as number[] };

      if (!this.auth.isAuthenticated()) return of(empty);
      if (ids.length === 0) {
        return of(empty).pipe(filter(() => this.checkIsCurrent(mediaType, generation, checkSession, version, sessionToken)));
      }

      const chunks: number[][] = [];
      for (let index = 0; index < ids.length; index += WatchedService.checkChunkSize) {
        chunks.push(ids.slice(index, index + WatchedService.checkChunkSize));
      }

      return from(chunks).pipe(
        takeWhile(() => this.checkIsCurrent(mediaType, generation, checkSession, version, sessionToken)),
        concatMap(chunk => this.http.post<WatchedCheckResponse>(`${environment.apiUrl}/watched/check`, {
          mediaType,
          tmdbIds: chunk,
        })),
        toArray(),
        map(responses => ({
          mediaType,
          watchedTmdbIds: uniquePositiveIds(responses.flatMap(response => response?.watchedTmdbIds ?? [])),
        })),
        filter(() => this.checkIsCurrent(mediaType, generation, checkSession, version, sessionToken)),
      );
    });
  }

  /**
   * Convenience form for surfaces holding targets rather than two id arrays.
   * Episodes are intentionally excluded: only current parent markers count.
   */
  checkMany(targets: readonly PersonalTarget[]): Observable<ReadonlySet<string>> {
    return defer(() => {
      const groups: Record<WatchedCheckMediaType, number[]> = { MOVIE: [], TV: [] };
      for (const target of targets) {
        if (target.mediaType !== 'MOVIE' && target.mediaType !== 'TV') continue;
        if (target.seasonNumber != null || target.episodeNumber != null) continue;
        groups[target.mediaType].push(target.tmdbId);
      }
      if (!this.auth.isAuthenticated()) return of(new Set<string>());

      return forkJoin({
        MOVIE: groups.MOVIE.length
          ? this.check('MOVIE', groups.MOVIE)
          : of({ mediaType: 'MOVIE' as const, watchedTmdbIds: [] }),
        TV: groups.TV.length
          ? this.check('TV', groups.TV)
          : of({ mediaType: 'TV' as const, watchedTmdbIds: [] }),
      }).pipe(
        map(({ MOVIE, TV }) => new Set<string>([
          ...MOVIE.watchedTmdbIds.map(id => `MOVIE:${id}`),
          ...TV.watchedTmdbIds.map(id => `TV:${id}`),
        ])),
      );
    });
  }

  private checkIsCurrent(
    mediaType: WatchedCheckMediaType,
    generation: number,
    checkSession: number,
    version: number,
    sessionToken: string | null,
  ): boolean {
    return generation === this.generation
      && checkSession === this.checkSessionGeneration
      && version === this.checkVersions.get(mediaType)
      && sessionToken === (this.auth.accessToken?.() ?? null)
      && this.auth.isAuthenticated();
  }
}

function uniquePositiveIds(ids: readonly number[]): number[] {
  const unique = new Set<number>();
  for (const id of ids) {
    if (Number.isInteger(id) && id > 0) unique.add(id);
  }
  return [...unique];
}
