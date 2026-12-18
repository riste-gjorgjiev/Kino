import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { firstValueFrom } from 'rxjs';
import { FavoriteService } from './favorite.service';
import { environment } from '../../../environments/environment';

const movie = {
  id: 42, itemType: 'MOVIE', mediaType: 'MOVIE', tmdbId: 550, title: 'Fight Club',
  subtitle: null, posterUrl: null, releaseDate: '1999-10-15', rating: 8.4,
  addedAt: '2026-12-01T10:00:00Z', detailId: 550, seasonNumber: null, episodeNumber: null,
};

describe('FavoriteService', () => {
  let service: FavoriteService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [FavoriteService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(FavoriteService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('adds a favorite as a PUT with the target body and seeds the id', async () => {
    const saved = firstValueFrom(service.add({ mediaType: 'MOVIE', tmdbId: 550 }));
    const request = http.expectOne(`${environment.apiUrl}/favorites`);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({
      mediaType: 'MOVIE', tmdbId: 550, seasonNumber: null, episodeNumber: null,
    });
    request.flush(movie);
    await saved;

    expect(service.isFavorite({ mediaType: 'MOVIE', tmdbId: 550 })).toBe(true);

    const removed = firstValueFrom(service.remove({ mediaType: 'MOVIE', tmdbId: 550 }));
    const del = http.expectOne(`${environment.apiUrl}/favorites/42`);
    expect(del.request.method).toBe('DELETE');
    del.flush(null);
    await removed;

    expect(service.isFavorite({ mediaType: 'MOVIE', tmdbId: 550 })).toBe(false);
  });

  it('looks up the id from the list before removing a title seeded without one', async () => {
    service.seed({ mediaType: 'MOVIE', tmdbId: 550 }, true);

    const removed = firstValueFrom(service.remove({ mediaType: 'MOVIE', tmdbId: 550 }));
    http.expectOne(req => req.url === `${environment.apiUrl}/favorites`)
      .flush({ page: 1, totalPages: 1, items: [movie], totalResults: 1 });
    const request = http.expectOne(`${environment.apiUrl}/favorites/42`);
    expect(request.request.method).toBe('DELETE');
    request.flush(null);
    await removed;
  });

  it('tracks a server count and forgets it on reset', () => {
    service.loadCount();
    http.expectOne(`${environment.apiUrl}/favorites/count`).flush({ count: 3 });
    expect(service.count()).toBe(3);
    expect(service.countLoaded()).toBe(true);

    service.reset();
    expect(service.countLoaded()).toBe(false);
  });
});
