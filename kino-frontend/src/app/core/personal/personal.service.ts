import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { PersonalTarget, personalKey } from '../models/personal.models';
import { PersonalState } from '../models/watchlist.models';
import { PersonalResponseDto } from '../models/log.models';
import { WatchlistService } from '../watchlist/watchlist.service';
import { FavoriteService } from '../favorites/favorite.service';
import { RatingService } from '../ratings/rating.service';
import { WatchedService } from '../watched/watched.service';

export const EMPTY_PERSONAL: PersonalState = {
  inWatchlist: false,
  favorite: false,
  rating: null,
  watched: false,
  logCount: 0,
};

export function normalizePersonal(personal: Partial<PersonalState> | null | undefined): PersonalState {
  return {
    inWatchlist: personal?.inWatchlist ?? false,
    favorite: personal?.favorite ?? false,
    rating: personal?.rating ?? null,
    watched: personal?.watched ?? false,
    logCount: personal?.logCount ?? 0,
  };
}

/** Authoritative keyed personal state shared by details, episode rows and modal saves. */
@Injectable({ providedIn: 'root' })
export class PersonalService {
  private readonly http = inject(HttpClient);
  private readonly watchlist = inject(WatchlistService);
  private readonly favorites = inject(FavoriteService);
  private readonly ratings = inject(RatingService);
  private readonly watched = inject(WatchedService);
  private readonly statesState = signal<ReadonlyMap<string, PersonalState>>(new Map());

  readonly states = this.statesState.asReadonly();

  state(target: PersonalTarget): PersonalState | undefined {
    return this.statesState().get(personalKey(target));
  }

  value(target: PersonalTarget): PersonalState {
    return this.state(target) ?? { ...EMPTY_PERSONAL };
  }

  /** Seeds every field, including explicit false and null values. */
  seed(target: PersonalTarget, personal: Partial<PersonalState> | null | undefined): void {
    const value = normalizePersonal(personal);
    const key = personalKey(target);
    this.statesState.update(states => new Map(states).set(key, value));
    this.watchlist.seed(target, value.inWatchlist);
    this.favorites.seed(target, value.favorite);
    this.ratings.seed(target, value.rating);
    this.watched.seed(target, value.watched, value.logCount);
  }

  patch(target: PersonalTarget, patch: Partial<PersonalState>): void {
    this.seed(target, { ...this.value(target), ...patch });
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
  }

  reset(): void {
    this.statesState.set(new Map());
  }

  /** Lightweight hydration used only after an explicit title-change selection. */
  hydrate(target: PersonalTarget): Observable<PersonalResponseDto> {
    const params: Record<string, string> = {
      mediaType: target.mediaType,
      tmdbId: String(target.tmdbId),
    };
    if (target.seasonNumber != null) params['seasonNumber'] = String(target.seasonNumber);
    if (target.episodeNumber != null) params['episodeNumber'] = String(target.episodeNumber);
    return this.http.get<PersonalResponseDto>(`${environment.apiUrl}/personal`, { params }).pipe(
      tap(response => this.applyResponse(response)),
    );
  }
}
