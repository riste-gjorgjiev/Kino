import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { PagedResponseDto } from '../models/paged-response.dto';
import { DiaryEntryDto, DiaryListParams } from '../models/diary.models';
import { MediaItemType } from '../models/watchlist.models';

/** Reads dated REVIEW + WATCH history. Current watched markers live elsewhere. */
@Injectable({ providedIn: 'root' })
export class DiaryService {
  private readonly http = inject(HttpClient);

  list(params?: DiaryListParams): Observable<PagedResponseDto<DiaryEntryDto>>;
  list(page?: number, year?: number | null, mediaType?: MediaItemType | null): Observable<PagedResponseDto<DiaryEntryDto>>;
  list(
    paramsOrPage?: DiaryListParams | number,
    year: number | null = null,
    mediaType: MediaItemType | null = null,
  ): Observable<PagedResponseDto<DiaryEntryDto>> {
    const params: DiaryListParams = typeof paramsOrPage === 'number'
      ? { page: paramsOrPage, year, mediaType }
      : paramsOrPage ?? { year, mediaType };
    const query: Record<string, string> = { page: String(params.page ?? 1) };
    if (params.year != null) query['year'] = String(params.year);
    if (params.mediaType) query['mediaType'] = params.mediaType;
    return this.http.get<PagedResponseDto<DiaryEntryDto>>(`${environment.apiUrl}/diary`, {
      params: query,
    });
  }
}
