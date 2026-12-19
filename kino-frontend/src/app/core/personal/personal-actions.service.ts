import { Injectable, inject, signal } from '@angular/core';
import { Observable, catchError, finalize, map, tap, throwError } from 'rxjs';
import { PersonalTarget, personalKey } from '../models/personal.models';
import { PersonalState } from '../models/watchlist.models';
import { PersonalService } from './personal.service';
import { WatchedService } from '../watched/watched.service';
import { WatchlistService } from '../watchlist/watchlist.service';
import { FavoriteService } from '../favorites/favorite.service';
import { RatingService } from '../ratings/rating.service';
import { RatingSummaryService } from '../ratings/rating-summary.service';
import { PersonalResponseDto } from '../models/log.models';
import { WatchlistEntryDto } from '../models/watchlist.models';
import { FavoriteEntryDto } from '../models/personal.models';
import { RatingEntryDto } from '../models/personal.models';
import { AuthService } from '../auth/auth.service';

/** Serializes writes per full target and keeps every shared control in sync. */
@Injectable({ providedIn: 'root' })
export class PersonalActionsService {
  private readonly personal = inject(PersonalService);
  private readonly watched = inject(WatchedService);
  private readonly watchlist = inject(WatchlistService);
  private readonly favorites = inject(FavoriteService);
  private readonly ratings = inject(RatingService);
  private readonly summaries = inject(RatingSummaryService);
  private readonly auth = inject(AuthService);
  private readonly pendingState = signal<ReadonlySet<string>>(new Set());

  readonly pending = this.pendingState.asReadonly();

  constructor() {
    this.auth.sessionCleared.subscribe(() => this.reset());
  }

  isPending(target: PersonalTarget): boolean {
    return this.pendingState().has(personalKey(target));
  }

  reset(): void {
    this.pendingState.set(new Set());
  }

  toggleWatched(target: PersonalTarget): Observable<PersonalResponseDto | null> {
    const next = !this.personal.value(target).watched;
    const patch: Partial<PersonalState> = next
      ? { watched: true, inWatchlist: false }
      : { watched: false };
    return this.run(target, patch, () => next
      ? this.watched.mark(target)
      : this.watched.unmark(target).pipe(map(() => null)), response => {
      if (response) {
        // WatchedService already refreshes the count when marking removes a save.
        this.personal.update(response.target, response.personal);
      } else {
        this.personal.update(target, { watched: false });
      }
      // Current markers are not diary events: totalWatches intentionally stays put.
    });
  }

  toggleFavorite(target: PersonalTarget): Observable<FavoriteEntryDto | null> {
    const next = !this.personal.value(target).favorite;
    return this.run(target, { favorite: next }, () => next
      ? this.favorites.add(target)
      : this.favorites.remove(target).pipe(map(() => null)), response => {
      this.personal.update(target, { favorite: next }, { favoriteItemId: response?.id ?? null });
      this.favorites.loadCount();
      this.summaries.invalidate(target);
    });
  }

  toggleWatchlist(target: PersonalTarget): Observable<WatchlistEntryDto | null> {
    const next = !this.personal.value(target).inWatchlist;
    return this.run(target, { inWatchlist: next }, () => next
      ? this.watchlist.add(target)
      : this.watchlist.remove(target).pipe(map(() => null)), response => {
      this.personal.update(target, { inWatchlist: next }, { watchlistItemId: response?.id ?? null });
      this.watchlist.loadCount();
    });
  }

  rate(target: PersonalTarget, score: number): Observable<RatingEntryDto> {
    return this.run(target, { rating: score, watched: true, inWatchlist: false },
      () => this.ratings.rate(target, score), response => {
        this.personal.update(target, {
          rating: response.score,
          watched: true,
          inWatchlist: false,
        }, { ratingId: response.id, watchlistItemId: null });
        this.watchlist.loadCount();
        this.summaries.invalidate(target);
      });
  }

  clearRating(target: PersonalTarget): Observable<void> {
    return this.run(target, { rating: null }, () => this.ratings.clear(target), () => {
      this.personal.update(target, { rating: null }, { ratingId: null });
      this.summaries.invalidate(target);
    });
  }

  private run<T>(
    target: PersonalTarget,
    optimisticPatch: Partial<PersonalState>,
    request: () => Observable<T>,
    onSuccess: (response: T) => void,
  ): Observable<T> {
    const key = personalKey(target);
    if (this.pendingState().has(key)) {
      return throwError(() => new Error('Another action for this title is already in progress'));
    }
    if (this.personal.status(target) !== 'loaded') {
      return throwError(() => new Error('Personal state is still loading; please try again shortly'));
    }

    // Create the cold request before optimistic state clears row ids. Removal
    // methods capture their DELETE URL now; subscription still happens below.
    let request$: Observable<T>;
    try {
      request$ = request();
    } catch (error) {
      return throwError(() => error);
    }

    const generation = this.personal.generation;
    const snapshot = this.personal.capture(target);
    this.pendingState.update(pending => new Set(pending).add(key));
    this.personal.update(target, optimisticPatch);

    return request$.pipe(
      tap(response => {
        if (generation === this.personal.generation) onSuccess(response);
      }),
      catchError((error: unknown) => {
        if (generation === this.personal.generation) this.personal.restore(target, snapshot);
        return throwError(() => error);
      }),
      finalize(() => {
        if (generation !== this.personal.generation) return;
        this.pendingState.update(pending => {
          const next = new Set(pending);
          next.delete(key);
          return next;
        });
      }),
    );
  }
}
