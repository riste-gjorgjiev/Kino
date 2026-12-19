import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { LogRequest, LogResponseDto } from '../models/log.models';
import { PersonalService } from '../personal/personal.service';
import { WatchlistService } from '../watchlist/watchlist.service';
import { FavoriteService } from '../favorites/favorite.service';

/** Unified watched/diary/rating/Like write. Deliberately no retry or idempotency wrapper. */
@Injectable({ providedIn: 'root' })
export class LogService {
  private readonly http = inject(HttpClient);
  private readonly personal = inject(PersonalService);
  private readonly watchlist = inject(WatchlistService);
  private readonly favorites = inject(FavoriteService);

  create(request: LogRequest): Observable<LogResponseDto> {
    const generation = this.personal.generation;
    return this.http.post<LogResponseDto>(`${environment.apiUrl}/logs`, request).pipe(
      tap(response => {
        if (generation !== this.personal.generation) return;
        this.personal.applyResponse(response);
        // Log responses intentionally contain no row ids. Revalidate just this target
        // so a subsequent remove/clear never needs to walk list pages.
        this.personal.rehydrate(response.target).subscribe({ error: () => undefined });
        // The server may have removed an existing row or changed a Like. Refresh both
        // authoritative totals after the atomic write has succeeded.
        this.watchlist.loadCount();
        this.favorites.loadCount();
      }),
    );
  }
}
