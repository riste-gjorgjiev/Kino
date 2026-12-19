import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map, switchMap, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { FavoriteEntryDto, PersonalTarget, personalKey } from '../models/personal.models';
import { PagedResponseDto } from '../models/paged-response.dto';

/**
 * The signed-in user's favorites, kept as a set of keys so every toggle on a page
 * stays in sync without extra requests.
 */
@Injectable({ providedIn: 'root' })
export class FavoriteService {
  private readonly http = inject(HttpClient);

  private readonly keysState = signal<ReadonlySet<string>>(new Set());
  private readonly ids = signal<ReadonlyMap<string, number>>(new Map());
  private readonly serverCount = signal<number | null>(null);
  private readonly countInFlight = signal(false);
  private countGeneration = 0;

  readonly count = computed(() => this.serverCount() ?? this.keysState().size);
  readonly countLoaded = computed(() => this.serverCount() !== null || this.countInFlight());

  isFavorite(target: PersonalTarget): boolean {
    return this.keysState().has(personalKey(target));
  }

  /** Records known state, e.g. from a details response. */
  seed(target: PersonalTarget, favorite: boolean, id?: number | null): void {
    const key = personalKey(target);
    this.keysState.update(keys => {
      const next = new Set(keys);
      if (favorite) next.add(key);
      else next.delete(key);
      return next;
    });
    this.ids.update(ids => {
      const next = new Map(ids);
      if (favorite && id != null) next.set(key, id);
      else if (!favorite) next.delete(key);
      return next;
    });
  }

  reset(): void {
    this.countGeneration++;
    this.countInFlight.set(false);
    this.keysState.set(new Set());
    this.ids.set(new Map());
    this.serverCount.set(null);
  }

  loadCount(): void {
    const generation = ++this.countGeneration;
    this.countInFlight.set(true);
    this.http
      .get<{ count: number }>(`${environment.apiUrl}/favorites/count`)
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

  add(target: PersonalTarget): Observable<FavoriteEntryDto> {
    return this.http
      .put<FavoriteEntryDto>(`${environment.apiUrl}/favorites`, targetBody(target))
      .pipe(tap(entry => this.seed(target, true, entry.id)));
  }

  /**
   * Removes a favorite. The id is known for anything favorited this session; for a
   * title that was already favorited on load, the list is fetched once to learn it.
   */
  remove(target: PersonalTarget): Observable<void> {
    const id = this.ids().get(personalKey(target));
    if (id != null) {
      return this.deleteById(id, target);
    }
    return this.fetchAll(1).pipe(switchMap(() => this.remove(target)));
  }

  private deleteById(id: number, target: PersonalTarget): Observable<void> {
    return this.http
      .delete<void>(`${environment.apiUrl}/favorites/${id}`)
      .pipe(
        tap(() => this.seed(target, false)),
        map(() => undefined),
      );
  }

  /** Pages through the user's favorites so their ids are known for removal. */
  private fetchAll(page: number): Observable<void> {
    return this.http
      .get<PagedResponseDto<FavoriteEntryDto>>(`${environment.apiUrl}/favorites`, { params: { page: String(page) } })
      .pipe(
        tap(response => {
          for (const entry of response.items) {
            this.seed(targetOfEntry(entry), true, entry.id);
          }
        }),
        switchMap(response => (page < response.totalPages ? this.fetchAll(page + 1) : new Observable<void>(s => {
          s.next();
          s.complete();
        }))),
        map(() => undefined),
      );
  }
}

/** The save target a stored row represents (episodes point at their show id). */
export function targetOfEntry(entry: FavoriteEntryDto | { itemType: string; detailId: number; tmdbId: number; seasonNumber: number | null; episodeNumber: number | null }): PersonalTarget {
  return entry.itemType === 'EPISODE'
    ? { mediaType: 'EPISODE', tmdbId: entry.detailId, seasonNumber: entry.seasonNumber, episodeNumber: entry.episodeNumber }
    : { mediaType: entry.itemType as PersonalTarget['mediaType'], tmdbId: entry.tmdbId };
}

/** The request body shared by the favorites and ratings endpoints. */
export function targetBody(target: PersonalTarget): Record<string, unknown> {
  return {
    mediaType: target.mediaType,
    tmdbId: target.tmdbId,
    seasonNumber: target.seasonNumber ?? null,
    episodeNumber: target.episodeNumber ?? null,
  };
}
