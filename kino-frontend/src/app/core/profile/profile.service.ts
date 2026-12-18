import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { PagedResponseDto } from '../models/paged-response.dto';
import { ProfileSummaryDto } from '../models/profile.models';
import { ReviewDto } from '../models/review.models';
import { WatchlistEntryDto } from '../models/watchlist.models';
import { FavoriteEntryDto, RatingEntryDto } from '../models/personal.models';

/** Reads the caller's own profile data. Profiles are private in Phase 3. */
@Injectable({ providedIn: 'root' })
export class ProfileService {
  private readonly http = inject(HttpClient);

  summary(): Observable<ProfileSummaryDto> {
    return this.http.get<ProfileSummaryDto>(`${environment.apiUrl}/profile/summary`);
  }

  /** The caller's review log, newest watched date first. */
  myReviews(page: number): Observable<PagedResponseDto<ReviewDto>> {
    return this.http.get<PagedResponseDto<ReviewDto>>(`${environment.apiUrl}/reviews/mine`, {
      params: { page: String(page) },
    });
  }

  /** Reuses the existing per-feature list endpoints. */
  watchlist(page: number): Observable<PagedResponseDto<WatchlistEntryDto>> {
    return this.http.get<PagedResponseDto<WatchlistEntryDto>>(`${environment.apiUrl}/watchlist`, {
      params: { page: String(page), sortBy: 'added', sortOrder: 'desc' },
    });
  }

  favorites(page: number): Observable<PagedResponseDto<FavoriteEntryDto>> {
    return this.http.get<PagedResponseDto<FavoriteEntryDto>>(`${environment.apiUrl}/favorites`, {
      params: { page: String(page) },
    });
  }

  ratings(page: number): Observable<PagedResponseDto<RatingEntryDto>> {
    return this.http.get<PagedResponseDto<RatingEntryDto>>(`${environment.apiUrl}/ratings`, {
      params: { page: String(page) },
    });
  }
}
