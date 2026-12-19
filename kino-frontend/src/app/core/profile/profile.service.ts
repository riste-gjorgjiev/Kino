import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { PagedResponseDto } from '../models/paged-response.dto';
import { PinnedFavoriteDto, ProfileSummaryDto } from '../models/profile.models';
import { ReviewDto } from '../models/review.models';
import { WatchlistEntryDto } from '../models/watchlist.models';
import { FavoriteEntryDto } from '../models/personal.models';

/** Reads and mutates the caller's own private profile. */
@Injectable({ providedIn: 'root' })
export class ProfileService {
  private readonly http = inject(HttpClient);

  summary(): Observable<ProfileSummaryDto> {
    return this.http.get<ProfileSummaryDto>(`${environment.apiUrl}/profile/summary`);
  }

  /** The caller's REVIEW-only log, newest watched date first. */
  myReviews(page: number): Observable<PagedResponseDto<ReviewDto>> {
    return this.http.get<PagedResponseDto<ReviewDto>>(`${environment.apiUrl}/reviews/mine`, {
      params: { page: String(page) },
    });
  }

  watchlist(page: number): Observable<PagedResponseDto<WatchlistEntryDto>> {
    return this.http.get<PagedResponseDto<WatchlistEntryDto>>(`${environment.apiUrl}/watchlist`, {
      params: { page: String(page), sortBy: 'added', sortOrder: 'desc' },
    });
  }

  /** Current Likes used both by the Likes tab and the pinned-favorite picker. */
  favorites(page: number): Observable<PagedResponseDto<FavoriteEntryDto>> {
    return this.http.get<PagedResponseDto<FavoriteEntryDto>>(`${environment.apiUrl}/favorites`, {
      params: { page: String(page) },
    });
  }

  /** Pins a current Like into a slot, replacing that slot's previous title. */
  pin(slot: number, favoriteItemId: number): Observable<PinnedFavoriteDto> {
    return this.http.put<PinnedFavoriteDto>(
      `${environment.apiUrl}/profile/favorites/${slot}`,
      { favoriteItemId },
    );
  }

  /** Removes only the pin. It deliberately does not unlike the title. */
  unpin(slot: number): Observable<void> {
    return this.http.delete<void>(`${environment.apiUrl}/profile/favorites/${slot}`);
  }

  /** Descriptive aliases for callers that prefer the domain name. */
  pinFavorite(slot: number, favoriteItemId: number): Observable<PinnedFavoriteDto> {
    return this.pin(slot, favoriteItemId);
  }

  unpinFavorite(slot: number): Observable<void> {
    return this.unpin(slot);
  }
}
