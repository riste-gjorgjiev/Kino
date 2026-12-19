import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, catchError, map, tap, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { PersonalTarget } from '../models/personal.models';
import {
  RatingSummaryDto,
  RatingSummaryState,
  RatingSummaryTarget,
  normalizeRatingSummary,
  ratingSummaryKey,
} from '../models/rating-summary.models';
import { LogModalService } from '../logs/log-modal.service';

const EMPTY_STATE: RatingSummaryState = { data: null, loading: false, error: '', stale: false };

/** Public exact-target community aggregates with active-entry refresh after writes. */
@Injectable({ providedIn: 'root' })
export class RatingSummaryService {
  private readonly http = inject(HttpClient);
  private readonly logModal = inject(LogModalService);
  private readonly statesState = signal<ReadonlyMap<string, RatingSummaryState>>(new Map());
  private readonly requests = new Map<string, number>();

  readonly states = this.statesState.asReadonly();

  constructor() {
    // A log can change diary, rating and Like aggregates atomically. Episodes are
    // deliberately excluded so they never invalidate the parent TV show summary.
    this.logModal.saved.subscribe(event => this.invalidate(event.target));
  }

  state(target: RatingSummaryTarget): RatingSummaryState {
    return this.statesState().get(ratingSummaryKey(target)) ?? { ...EMPTY_STATE };
  }

  load(target: RatingSummaryTarget): Observable<RatingSummaryDto> {
    const key = ratingSummaryKey(target);
    const request = (this.requests.get(key) ?? 0) + 1;
    this.requests.set(key, request);
    this.update(key, current => ({ ...current, loading: true, error: '' }));

    return this.http.get<RatingSummaryDto>(
      `${environment.apiUrl}/ratings/${target.mediaType}/${target.tmdbId}/summary`,
    ).pipe(
      map(normalizeRatingSummary),
      tap(summary => {
        if (this.requests.get(key) !== request) return;
        const refresh = this.state(target).stale;
        this.update(key, current => ({
          ...current,
          data: summary,
          loading: false,
          stale: false,
          error: '',
        }));
        if (refresh) this.load(target).subscribe({ error: () => undefined });
      }),
      catchError((error: unknown) => {
        if (this.requests.get(key) === request) {
          this.update(key, current => ({
            ...current,
            loading: false,
            stale: false,
            error: this.errorMessage(error),
          }));
        }
        return throwError(() => error);
      }),
    );
  }

  /** Marks an inactive entry stale; refreshes an already requested/visible entry once. */
  invalidate(target: PersonalTarget | RatingSummaryTarget): void {
    if (!this.isExactTarget(target)) return;
    const key = ratingSummaryKey(target);
    const current = this.statesState().get(key);
    if (!current) return;
    if (current.loading) {
      this.update(key, value => ({ ...value, stale: true }));
      return;
    }
    this.load(target).subscribe({ error: () => undefined });
  }

  private isExactTarget(target: PersonalTarget | RatingSummaryTarget): target is RatingSummaryTarget {
    return (target.mediaType === 'MOVIE' || target.mediaType === 'TV')
      && !('seasonNumber' in target && target.seasonNumber != null)
      && !('episodeNumber' in target && target.episodeNumber != null);
  }

  private update(
    key: string,
    updater: (current: RatingSummaryState) => RatingSummaryState,
  ): void {
    this.statesState.update(states => {
      const next = new Map(states);
      next.set(key, updater(next.get(key) ?? { ...EMPTY_STATE }));
      return next;
    });
  }

  private errorMessage(error: unknown): string {
    return (error as { error?: { message?: string } })?.error?.message
      ?? 'Could not load community ratings. Please try again.';
  }
}
