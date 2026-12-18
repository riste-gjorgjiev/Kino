import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ReviewDto, ReviewPageDto, SaveReviewRequest } from '../models/review.models';
import { PersonalTarget } from '../models/personal.models';

/** Reads and writes review-log entries for a title. */
@Injectable({ providedIn: 'root' })
export class ReviewService {
  private readonly http = inject(HttpClient);

  /** All entries for a title, newest watched date first, with the summary. */
  list(target: PersonalTarget, page = 1): Observable<ReviewPageDto> {
    const params: Record<string, string> = {
      mediaType: target.mediaType,
      tmdbId: String(target.tmdbId),
      page: String(page),
    };
    if (target.seasonNumber != null) params['seasonNumber'] = String(target.seasonNumber);
    if (target.episodeNumber != null) params['episodeNumber'] = String(target.episodeNumber);
    return this.http.get<ReviewPageDto>(`${environment.apiUrl}/reviews`, { params });
  }

  /** Adds a new entry (a rewatch is a second entry, not an edit). */
  create(request: SaveReviewRequest): Observable<ReviewDto> {
    return this.http.post<ReviewDto>(`${environment.apiUrl}/reviews`, request);
  }

  /** Edits an existing entry; only the author may do this. */
  update(id: number, request: SaveReviewRequest): Observable<ReviewDto> {
    return this.http.put<ReviewDto>(`${environment.apiUrl}/reviews/${id}`, request);
  }

  delete(id: number): Observable<void> {
    return this.http.delete<void>(`${environment.apiUrl}/reviews/${id}`);
  }
}
