import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { firstValueFrom } from 'rxjs';
import { RatingSummaryService } from './rating-summary.service';
import { LogModalService } from '../logs/log-modal.service';
import { LogSavedEvent } from '../models/log.models';
import { RatingSummaryTarget } from '../models/rating-summary.models';
import { PersonalTarget } from '../models/personal.models';
import { environment } from '../../../environments/environment';

const movie: RatingSummaryTarget = { mediaType: 'MOVIE', tmdbId: 550 };
const url = `${environment.apiUrl}/ratings/MOVIE/550/summary`;

function summary(averageStars = 4.25) {
  return {
    averageStars,
    totalRatings: 2,
    totalWatches: 3,
    totalLikes: 1,
    distribution: { '8': 2 },
  };
}

describe('RatingSummaryService', () => {
  let service: RatingSummaryService;
  let logModal: LogModalService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(RatingSummaryService);
    logModal = TestBed.inject(LogModalService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('loads the exact public URL and normalizes every bucket without rescaling averageStars', async () => {
    const done = firstValueFrom(service.load(movie));
    http.expectOne(url).flush(summary());
    const result = await done;
    expect(result.averageStars).toBe(4.25);
    expect(result.distribution['1']).toBe(0);
    expect(result.distribution['8']).toBe(2);
    expect(result.distribution['10']).toBe(0);
    expect(service.state(movie).loading).toBe(false);
  });

  it('does not fetch an inactive entry but refreshes an active entry on invalidation', async () => {
    service.invalidate(movie);
    http.expectNone(url);

    const done = firstValueFrom(service.load(movie));
    http.expectOne(url).flush(summary());
    await done;
    service.invalidate(movie);
    http.expectOne(url).flush(summary(4.5));
    expect(service.state(movie).data?.averageStars).toBe(4.5);
  });

  it('coalesces an invalidation during loading into one follow-up request', async () => {
    const done = firstValueFrom(service.load(movie));
    const first = http.expectOne(url);
    service.invalidate(movie);
    expect(service.state(movie).stale).toBe(true);
    first.flush(summary());
    await done;

    const second = http.expectOne(url);
    second.flush(summary(4.5));
    expect(service.state(movie).data?.averageStars).toBe(4.5);
    expect(service.state(movie).stale).toBe(false);
  });

  it('invalidates exact movie logs but never a parent TV summary for episode logs', async () => {
    const show: RatingSummaryTarget = { mediaType: 'TV', tmdbId: 1399 };
    const showUrl = `${environment.apiUrl}/ratings/TV/1399/summary`;
    const loaded = firstValueFrom(service.load(show));
    http.expectOne(showUrl).flush(summary());
    await loaded;

    const episode: PersonalTarget = { mediaType: 'EPISODE', tmdbId: 1399, seasonNumber: 1, episodeNumber: 2 };
    logModal.saved.next({ target: episode } as LogSavedEvent);
    http.expectNone(showUrl);

    const movieLoaded = firstValueFrom(service.load(movie));
    http.expectOne(url).flush(summary());
    await movieLoaded;
    logModal.saved.next({ target: movie } as LogSavedEvent);
    http.expectOne(url).flush(summary(4.5));
  });
});
