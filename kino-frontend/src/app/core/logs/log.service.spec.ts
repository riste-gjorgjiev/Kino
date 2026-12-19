import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { firstValueFrom } from 'rxjs';
import { LogService } from './log.service';
import { PersonalService } from '../personal/personal.service';
import { WatchedService } from '../watched/watched.service';
import { environment } from '../../../environments/environment';

const target = { mediaType: 'EPISODE' as const, tmdbId: 1396, seasonNumber: 1, episodeNumber: 2 };
const response = {
  target,
  snapshot: { title: 'Breaking Bad — Episode Two', subtitle: 'S1E2', posterUrl: null, releaseDate: '2008-01-21', rating: 9 },
  personal: { inWatchlist: false, favorite: true, rating: 9, watched: true, logCount: 2 },
  diaryEntry: null,
  diaryEntryType: 'WATCH',
  removedFromWatchlist: true,
};

describe('LogService', () => {
  let service: LogService;
  let personal: PersonalService;
  let watched: WatchedService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(LogService);
    personal = TestBed.inject(PersonalService);
    watched = TestBed.inject(WatchedService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('sends one atomic request and seeds the authoritative response', async () => {
    const done = firstValueFrom(service.create({
      ...target,
      watchedOn: '2026-12-18',
      rewatch: true,
      rating: 9,
      clearRating: false,
      favorite: true,
      reviewBody: '',
    }));
    const request = http.expectOne(`${environment.apiUrl}/logs`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toMatchObject({
      mediaType: 'EPISODE', tmdbId: 1396, seasonNumber: 1, episodeNumber: 2,
      rating: 9, clearRating: false, favorite: true, reviewBody: '',
    });
    request.flush(response);
    await done;

    expect(personal.value(target)).toEqual(response.personal);
    expect(watched.isWatched(target)).toBe(true);
    expect(watched.logCount(target)).toBe(2);
    http.expectOne(`${environment.apiUrl}/watchlist/count`).flush({ count: 0 });
    http.expectOne(`${environment.apiUrl}/favorites/count`).flush({ count: 1 });
  });
});
