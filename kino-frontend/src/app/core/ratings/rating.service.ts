import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map, switchMap, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { RatingEntryDto, PersonalTarget, personalKey } from '../models/personal.models';
import { targetBody, targetOfEntry } from '../favorites/favorite.service';
import { PagedResponseDto } from '../models/paged-response.dto';
import { WatchedService } from '../watched/watched.service';
import { WatchlistService } from '../watchlist/watchlist.service';

/**
 * The signed-in user's scores, keyed like the favorites so a star control on the
 * details page and one on an episode row read the same state.
 */
@Injectable({ providedIn: 'root' })
export class RatingService {
  private readonly http = inject(HttpClient);
  private readonly watched = inject(WatchedService);
  private readonly watchlist = inject(WatchlistService);

  private readonly scores = signal<ReadonlyMap<string, number>>(new Map());
  private readonly ids = signal<ReadonlyMap<string, number>>(new Map());

  score(target: PersonalTarget): number | null {
    return this.scores().get(personalKey(target)) ?? null;
  }

  seed(target: PersonalTarget, score: number | null, id?: number | null): void {
    const key = personalKey(target);
    this.scores.update(scores => {
      const next = new Map(scores);
      if (score == null) next.delete(key);
      else next.set(key, score);
      return next;
    });
    this.ids.update(ids => {
      const next = new Map(ids);
      if (score != null && id != null) next.set(key, id);
      else if (score == null) next.delete(key);
      return next;
    });
  }

  reset(): void {
    this.scores.set(new Map());
    this.ids.set(new Map());
  }

  /** Upserts a score (1–10). */
  rate(target: PersonalTarget, score: number): Observable<RatingEntryDto> {
    const body = { ...targetBody(target), score };
    return this.http
      .put<RatingEntryDto>(`${environment.apiUrl}/ratings`, body)
      .pipe(tap(entry => {
        this.seed(target, entry.score, entry.id);
        // PUT /api/ratings guarantees these side effects in the same backend transaction.
        this.watched.seed(target, true, this.watched.logCount(target));
        this.watchlist.seed(target, false);
      }));
  }

  /**
   * Removes the rating. The id is known for anything rated this session; otherwise
   * the rating list is fetched once to find it (a reload, or seeded from details).
   */
  clear(target: PersonalTarget): Observable<void> {
    const id = this.ids().get(personalKey(target));
    if (id != null) {
      return this.deleteById(id, target);
    }
    return this.fetchAll(1).pipe(switchMap(() => this.clear(target)));
  }

  private deleteById(id: number, target: PersonalTarget): Observable<void> {
    return this.http
      .delete<void>(`${environment.apiUrl}/ratings/${id}`)
      .pipe(
        tap(() => this.seed(target, null)),
        map(() => undefined),
      );
  }

  private fetchAll(page: number): Observable<void> {
    return this.http
      .get<PagedResponseDto<RatingEntryDto>>(`${environment.apiUrl}/ratings`, { params: { page: String(page) } })
      .pipe(
        tap(response => {
          for (const entry of response.items) {
            this.seed(targetOfEntry(entry), entry.score, entry.id);
          }
        }),
        switchMap(response =>
          page < response.totalPages
            ? this.fetchAll(page + 1)
            : new Observable<void>(subscriber => {
                subscriber.next();
                subscriber.complete();
              }),
        ),
        map(() => undefined),
      );
  }

  /** The id of the stored rating for a target (used to delete it). */
  ratingId(target: PersonalTarget): number | null {
    return this.ids().get(personalKey(target)) ?? null;
  }
}
