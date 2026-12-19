import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { firstValueFrom } from 'rxjs';
import { ProfileService } from './profile.service';
import { environment } from '../../../environments/environment';

const API = environment.apiUrl;

describe('ProfileService S6', () => {
  let service: ProfileService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(ProfileService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('reads the canonical summary without converting averageStars', async () => {
    const done = firstValueFrom(service.summary());
    const request = http.expectOne(`${API}/profile/summary`);
    expect(request.request.method).toBe('GET');
    const body = {
      watchlistCount: 4, likesCount: 3, ratingsCount: 2, reviewsCount: 1,
      watchedCount: 8, watchedThisYearCount: 5, averageStars: 4.5,
      ratingDistribution: { 9: 2 }, pinnedFavorites: [],
    };
    request.flush(body);
    await expect(done).resolves.toEqual(body);
    expect((await done).averageStars).toBe(4.5);
  });

  it('uses REVIEW-only mine and current paged Likes endpoints', async () => {
    const reviews = firstValueFrom(service.myReviews(3));
    const reviewRequest = http.expectOne(req => req.url === `${API}/reviews/mine`);
    expect(reviewRequest.request.params.get('page')).toBe('3');
    reviewRequest.flush({ page: 3, totalPages: 4, totalResults: 0, items: [] });
    await reviews;

    const likes = firstValueFrom(service.favorites(2));
    const likeRequest = http.expectOne(req => req.url === `${API}/favorites`);
    expect(likeRequest.request.params.get('page')).toBe('2');
    likeRequest.flush({ page: 2, totalPages: 2, totalResults: 0, items: [] });
    await likes;
  });

  it('pins by slot and favorite item id, and unpins without a Like delete', async () => {
    const pinned = firstValueFrom(service.pin(2, 42));
    const put = http.expectOne(`${API}/profile/favorites/2`);
    expect(put.request.method).toBe('PUT');
    expect(put.request.body).toEqual({ favoriteItemId: 42 });
    put.flush({ slotPosition: 2, favoriteItemId: 42 });
    await pinned;

    const unpinned = firstValueFrom(service.unpin(2));
    const remove = http.expectOne(`${API}/profile/favorites/2`);
    expect(remove.request.method).toBe('DELETE');
    remove.flush(null);
    await unpinned;
    http.expectNone(req => req.url === `${API}/favorites/42`);
  });
});
