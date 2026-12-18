import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { firstValueFrom } from 'rxjs';
import { RatingService } from './rating.service';
import { environment } from '../../../environments/environment';

const rated = {
  id: 9, itemType: 'MOVIE', mediaType: 'MOVIE', tmdbId: 550, title: 'Fight Club',
  subtitle: null, posterUrl: null, releaseDate: '1999-10-15', rating: 8.4,
  score: 8, ratedAt: '2026-12-01T10:00:00Z', detailId: 550, seasonNumber: null, episodeNumber: null,
};

describe('RatingService', () => {
  let service: RatingService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [RatingService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(RatingService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('rate upserts a PUT with the score and stores it', async () => {
    const done = firstValueFrom(service.rate({ mediaType: 'MOVIE', tmdbId: 550 }, 8));
    const request = http.expectOne(`${environment.apiUrl}/ratings`);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toMatchObject({ mediaType: 'MOVIE', tmdbId: 550, score: 8 });
    request.flush(rated);
    await done;

    expect(service.score({ mediaType: 'MOVIE', tmdbId: 550 })).toBe(8);
    expect(service.ratingId({ mediaType: 'MOVIE', tmdbId: 550 })).toBe(9);
  });

  it('clear deletes the stored rating and forgets the score', async () => {
    service.seed({ mediaType: 'MOVIE', tmdbId: 550 }, 8, 9);

    const done = firstValueFrom(service.clear({ mediaType: 'MOVIE', tmdbId: 550 }));
    const request = http.expectOne(`${environment.apiUrl}/ratings/9`);
    expect(request.request.method).toBe('DELETE');
    request.flush(null);
    await done;

    expect(service.score({ mediaType: 'MOVIE', tmdbId: 550 })).toBeNull();
  });

  it('unrated targets return null', () => {
    expect(service.score({ mediaType: 'TV', tmdbId: 1396 })).toBeNull();
  });
});
