import { expect, test, Page } from '@playwright/test';

const movieCard = (id: number, title: string) => ({
  id, mediaType: 'MOVIE', title, posterUrl: null, rating: 7.5, date: '2024-01-01',
});
const tvCard = (id: number, title: string) => ({
  id, mediaType: 'TV', title, posterUrl: null, rating: 8.1, date: '2024-02-01',
});
const personCard = (id: number, name: string) => ({
  id, mediaType: 'PERSON', title: name, posterUrl: null, rating: null, date: null,
});

const details = (id: number, title: string, mediaType: 'MOVIE' | 'TV', personal: unknown = null) => ({
  id,
  mediaType,
  title,
  tagline: 'A test tagline',
  overview: 'A test overview',
  posterUrl: null,
  backdropUrl: null,
  rating: 7.5,
  date: '2024-01-01',
  genres: ['Action'],
  runtimeMinutes: 120,
  status: 'Released',
  originalLanguage: 'en',
  creator: null,
  directors: ['Test Director'],
  crew: [{ role: 'Director', members: [{ id: 10, name: 'Test Director', job: 'Director', department: 'Directing', profileUrl: null }] }],
  spokenLanguages: ['English'],
  productionCountries: ['United States'],
  imdbId: 'tt0000001',
  cast: [],
  videos: [],
  keywords: [],
  recommendations: [],
  personal,
});

const publicReview = {
  id: 1,
  itemType: 'MOVIE',
  mediaType: 'MOVIE',
  tmdbId: 1,
  authorId: 7,
  authorDisplayName: 'Public Reviewer',
  body: 'A public review',
  score: 9,
  ratingStars: 4.5,
  watchedOn: '2026-12-17',
  rewatch: false,
  createdAt: '2026-12-17T20:00:00Z',
  updatedAt: '2026-12-17T20:00:00Z',
  mine: false,
  detailId: 1,
  seasonNumber: null,
  episodeNumber: null,
  title: 'Trending Movie',
  subtitle: null,
  posterUrl: null,
  releaseDate: '2024-01-01',
  releaseYear: 2024,
  liked: null,
  entryType: 'REVIEW',
};

const paged = (items: unknown[], page = 1) => ({
  page,
  totalPages: 1,
  items,
  totalResults: items.length,
});

const personDetails = {
  id: 3,
  name: 'Christian Bale',
  biography: 'A test biography',
  profileUrl: null,
  birthday: '1974-01-30',
  deathday: null,
  placeOfBirth: 'Wales',
  alsoKnownAs: [],
  knownForDepartment: 'Acting',
  credits: [
    {
      id: 3,
      mediaType: 'MOVIE',
      title: 'Batman Begins',
      posterUrl: null,
      rating: 8.2,
      date: '2005-06-15',
      character: 'Bruce Wayne',
      popularity: 91.4,
      roles: [
        { creditId: '3-cast', type: 'CAST', character: 'Bruce Wayne', department: null, job: null },
        { creditId: '3-crew', type: 'CREW', character: null, department: 'Directing', job: 'Director' },
      ],
    },
    {
      id: 3,
      mediaType: 'TV',
      title: 'Batman: The Series',
      posterUrl: null,
      rating: 8.1,
      date: '2024-02-01',
      character: 'Guest Voice',
      popularity: 72.1,
      roles: [
        { creditId: '3-tv-cast', type: 'CAST', character: 'Guest Voice', department: null, job: null },
      ],
    },
    {
      id: 4,
      mediaType: 'MOVIE',
      title: 'Directed Film',
      posterUrl: null,
      rating: 7.4,
      date: null,
      character: null,
      popularity: null,
      roles: [
        { creditId: '4-crew', type: 'CREW', character: null, department: 'Directing', job: 'director' },
      ],
    },
  ],
};

const homeLanding = {
  hero: {
    id: 1,
    mediaType: 'MOVIE',
    title: 'Trending Movie',
    releaseYear: 2024,
    backdropUrl: 'https://image.tmdb.org/t/p/w500/backdrop.jpg',
    tagline: 'A test tagline',
    directors: ['Test Director'],
  },
  popular: [
    movieCard(1, 'Popular Movie 1'),
    tvCard(2, 'Popular Show 1'),
    movieCard(3, 'Popular Movie 2'),
    tvCard(4, 'Popular Show 2'),
    movieCard(5, 'Popular Movie 3'),
    tvCard(6, 'Popular Show 3'),
  ],
};

const homeActivity = [
  {
    itemType: 'MOVIE',
    mediaType: 'MOVIE',
    tmdbId: 1,
    detailId: 1,
    title: 'Rated Movie',
    subtitle: null,
    posterUrl: null,
    releaseDate: '2024-01-01',
    activityType: 'RATING',
    activityAt: '2026-12-18T10:00:00Z',
    score: 9,
    seasonNumber: null,
    episodeNumber: null,
  },
  {
    itemType: 'TV',
    mediaType: 'TV',
    tmdbId: 2,
    detailId: 2,
    title: 'Reviewed Show',
    subtitle: null,
    posterUrl: null,
    releaseDate: '2025-01-01',
    activityType: 'REVIEW',
    activityAt: '2026-12-17T10:00:00Z',
    score: null,
    seasonNumber: null,
    episodeNumber: null,
  },
];

const weeklyMovies = Array.from({ length: 6 }, (_, index) =>
  movieCard(101 + index, `Weekly Film ${index + 1}`));
const weeklyShows = Array.from({ length: 6 }, (_, index) =>
  tvCard(201 + index, `Weekly Show ${index + 1}`));
const sciFiMovies = Array.from({ length: 6 }, (_, index) =>
  movieCard(301 + index, `Sci-Fi Film ${index + 1}`));

const genres = [
  { id: 878, name: 'Science Fiction' },
  { id: 28, name: 'Action' },
  { id: 18, name: 'Drama' },
];

const recentReviews = [
  {
    id: 901,
    itemType: 'MOVIE',
    mediaType: 'MOVIE',
    tmdbId: 101,
    detailId: 101,
    title: 'Weekly Film 1',
    subtitle: null,
    posterUrl: null,
    releaseDate: '2024-01-01',
    authorDisplayName: 'Public Reviewer',
    score: 9,
    createdAt: '2026-12-18T10:00:00Z',
    seasonNumber: null,
    episodeNumber: null,
  },
  {
    id: 902,
    itemType: 'EPISODE',
    mediaType: 'TV',
    tmdbId: 201,
    detailId: 201,
    title: 'Weekly Show 1',
    subtitle: 'The Crossing',
    posterUrl: null,
    releaseDate: '2024-02-01',
    authorDisplayName: 'Episode Reviewer',
    score: 7,
    createdAt: '2026-12-17T10:00:00Z',
    seasonNumber: 1,
    episodeNumber: 2,
  },
];

function fakeAccessToken(): string {
  const payload = Buffer.from(
    JSON.stringify({ sub: '1', exp: Math.floor(Date.now() / 1000) + 3600 }),
  ).toString('base64url');
  return `header.${payload}.signature`;
}

const authResponse = () => ({
  accessToken: fakeAccessToken(),
  refreshToken: 'refresh-token',
  expiresInSeconds: 900,
  refreshExpiresInSeconds: 2592000,
  user: {
    id: 1,
    email: 'test@example.com',
    displayName: 'Test User',
    role: 'USER',
    createdAt: new Date(0).toISOString(),
  },
});

const savedMovie = {
  id: 42,
  itemType: 'MOVIE',
  mediaType: 'MOVIE',
  tmdbId: 550,
  title: 'Saved Movie',
  subtitle: null,
  posterUrl: null,
  releaseDate: '1999-10-15',
  rating: 8.4,
  addedAt: '2026-12-01T10:00:00Z',
  detailId: 550,
  seasonNumber: null,
  episodeNumber: null,
};

const savedEpisode = {
  ...savedMovie,
  id: 43,
  itemType: 'EPISODE',
  mediaType: 'TV',
  tmdbId: 1396,
  title: 'Breaking Bad — Pilot',
  subtitle: 'Pilot',
  detailId: 1396,
  seasonNumber: 1,
  episodeNumber: 2,
};

function browsePayload(url: URL, media: 'MOVIE' | 'TV') {
  const params = url.searchParams;
  const page = Number(params.get('page') ?? '1');
  const movies = media === 'MOVIE';
  let items = movies ? weeklyMovies : weeklyShows;

  if (params.get('genreId') === '878') {
    items = movies
      ? sciFiMovies
      : weeklyShows.map((item, index) => ({ ...item, title: `Sci-Fi Show ${index + 1}` }));
  } else if (params.get('sortBy') === 'vote_average.desc' && !params.has('decade') && !params.has('year')) {
    items = [movies ? movieCard(4, 'Top Rated Movie') : tvCard(4, 'Top Rated Show')];
  } else if (params.get('category') === 'upcoming') {
    items = [movieCard(5, 'Upcoming Movie')];
  } else if (params.get('category') === 'on-the-air') {
    items = [tvCard(5, 'On Air Show')];
  }

  if (page > 1) {
    items = items.map((item, index) => ({
      ...item,
      id: item.id + (page - 1) * 100 + index,
      title: `${item.title} · Page ${page}`,
    }));
  }

  return { page, totalPages: 3, items, totalResults: 42 };
}

async function mockApi(page: Page, options: {
  activity?: unknown[];
  recent?: unknown[] | 'error';
} = {}): Promise<void> {
  const watchlistRows = [savedMovie, savedEpisode];
  const watchedMarkers = new Set<string>();
  const logCounts = new Map<string, number>();
  const markerKey = (mediaType: unknown, tmdbId: unknown) => `${String(mediaType)}:${Number(tmdbId)}`;
  const personalState = (mediaType: unknown, tmdbId: unknown) => ({
    inWatchlist: watchlistRows.some(row => row.itemType === mediaType && row.tmdbId === Number(tmdbId)),
    favorite: false,
    rating: null,
    watched: watchedMarkers.has(markerKey(mediaType, tmdbId)),
    logCount: logCounts.get(markerKey(mediaType, tmdbId)) ?? 0,
  });

  await page.route('**/api/**', async route => {
    const request = route.request();
    const method = request.method();
    const path = new URL(request.url()).pathname.replace(/^\/api/, '');
    const authorised = request.headers()['authorization']?.startsWith('Bearer ') ?? false;
    const json = async (body: unknown, status = 200) => route.fulfill({
      status,
      contentType: 'application/json',
      body: JSON.stringify(body),
    });
    const unauthorized = async () => json({ status: 401, message: 'Authentication required' }, 401);

    if (path === '/auth/login' || path === '/auth/register' || path === '/auth/refresh') {
      return json(authResponse());
    }
    if (path === '/auth/logout') {
      if (!authorised) return unauthorized();
      return route.fulfill({ status: 204, body: '' });
    }

    const publicSummary = method === 'GET'
      && /^\/ratings\/(MOVIE|TV)\/\d+\/summary$/.test(path);
    const privatePath = path.startsWith('/watchlist')
      || path.startsWith('/favorites')
      || (path.startsWith('/ratings') && !publicSummary)
      || path === '/personal'
      || path.startsWith('/personal/')
      || path.startsWith('/profile')
      || path.startsWith('/diary')
      || path.startsWith('/watched')
      || path.startsWith('/logs')
      || path === '/home/activity'
      || path === '/reviews/mine'
      || path === '/reviews/count'
      || (path === '/reviews' && method !== 'GET');
    if (privatePath && !authorised) return unauthorized();

    if (publicSummary) {
      return json({
        averageStars: 4.25,
        totalRatings: 4,
        totalWatches: 7,
        totalLikes: 3,
        distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 1, 7: 0, 8: 1, 9: 1, 10: 1 },
      });
    }
    if (path === '/personal/batch' && method === 'POST') {
      const body = JSON.parse(request.postData() ?? '{}');
      const targets = Array.isArray(body.targets) ? body.targets : [];
      if (targets.length > 50) return json({ message: 'At most 50 targets are allowed' }, 400);
      return json({
        items: targets.map((target: Record<string, unknown>) => ({
          target,
          personal: personalState(target.mediaType, target.tmdbId),
          watchlistItemId: null,
          favoriteItemId: null,
          ratingId: null,
        })),
      });
    }
    if (path === '/favorites/count' && method === 'GET') return json({ count: 0 });
    if (path === '/profile/summary' && method === 'GET') {
      return json({
        watchlistCount: watchlistRows.length,
        likesCount: 0,
        ratingsCount: 0,
        reviewsCount: 0,
        watchedCount: 0,
        watchedThisYearCount: 0,
        averageStars: null,
        ratingDistribution: Object.fromEntries(Array.from({ length: 10 }, (_, index) => [String(index + 1), 0])),
        pinnedFavorites: Array.from({ length: 4 }, (_, index) => ({
          slotPosition: index + 1, favoriteItemId: null, itemType: null, mediaType: null,
          tmdbId: null, detailId: null, title: null, subtitle: null, posterUrl: null,
          releaseDate: null, releaseYear: null,
        })),
      });
    }
    const profilePin = path.match(/^\/profile\/favorites\/(\d+)$/);
    if (profilePin && method === 'PUT') {
      const body = JSON.parse(request.postData() ?? '{}');
      return json({ slotPosition: Number(profilePin[1]), favoriteItemId: body.favoriteItemId });
    }
    if (profilePin && method === 'DELETE') return route.fulfill({ status: 204, body: '' });
    if (path === '/diary' && method === 'GET') return json(paged([]));
    if (path === '/reviews/mine' && method === 'GET') return json(paged([]));
    if (path === '/watched/check' && method === 'POST') {
      const body = JSON.parse(request.postData() ?? '{}');
      const mediaType = String(body.mediaType ?? '');
      const ids = [...new Set((Array.isArray(body.tmdbIds) ? body.tmdbIds : []).map(Number))];
      if ((mediaType !== 'MOVIE' && mediaType !== 'TV') || ids.length > 500
        || ids.some(id => !Number.isInteger(id) || id <= 0)) {
        return json({ message: 'Invalid watched check request' }, 400);
      }
      return json({
        mediaType,
        watchedTmdbIds: ids.filter(id => watchedMarkers.has(markerKey(mediaType, id))),
      });
    }
    if (path === '/watched' && method === 'PUT') {
      const body = JSON.parse(request.postData() ?? '{}');
      const key = markerKey(body.mediaType, body.tmdbId);
      watchedMarkers.add(key);
      const target = {
        mediaType: body.mediaType,
        tmdbId: Number(body.tmdbId),
        seasonNumber: body.seasonNumber ?? null,
        episodeNumber: body.episodeNumber ?? null,
      };
      return json({
        target,
        snapshot: { title: 'Trending Movie', subtitle: null, posterUrl: null, releaseDate: '2024-01-01', rating: 7.5 },
        personal: personalState(body.mediaType, body.tmdbId),
      }, 201);
    }
    const smokeWatchedDelete = path.match(/^\/watched\/([^/]+)\/(\d+)$/);
    if (smokeWatchedDelete && method === 'DELETE') {
      watchedMarkers.delete(markerKey(smokeWatchedDelete[1], smokeWatchedDelete[2]));
      return route.fulfill({ status: 204, body: '' });
    }
    if (path === '/logs' && method === 'POST') {
      const body = JSON.parse(request.postData() ?? '{}');
      const key = markerKey(body.mediaType, body.tmdbId);
      watchedMarkers.add(key);
      if (body.watchedOn || String(body.reviewBody ?? '').trim()) {
        logCounts.set(key, (logCounts.get(key) ?? 0) + 1);
      }
      const target = {
        mediaType: body.mediaType,
        tmdbId: Number(body.tmdbId),
        seasonNumber: body.seasonNumber ?? null,
        episodeNumber: body.episodeNumber ?? null,
      };
      return json({
        target,
        snapshot: { title: 'Trending Movie', subtitle: null, posterUrl: null, releaseDate: '2024-01-01', rating: 7.5 },
        personal: personalState(body.mediaType, body.tmdbId),
        diaryEntry: null,
        diaryEntryType: null,
        removedFromWatchlist: false,
      });
    }
    if (path === '/watched' && method === 'GET') return json(paged([]));
    if (path === '/favorites' && method === 'GET') return json(paged([]));
    if (path === '/home/landing' && method === 'GET') return json(homeLanding);
    if (path === '/home/activity' && method === 'GET') {
      return json(options.activity ?? homeActivity);
    }
    if (path === '/reviews/recent' && method === 'GET') {
      if (options.recent === 'error') return json({ message: 'Recent reviews unavailable' }, 500);
      return json(options.recent ?? recentReviews);
    }
    if (path === '/movies/genres' && method === 'GET') return json(genres);
    if (path === '/tv/genres' && method === 'GET') return json(genres);
    if (path === '/movies/browse' && method === 'GET') {
      return json(browsePayload(new URL(request.url()), 'MOVIE'));
    }
    if (path === '/tv/browse' && method === 'GET') {
      return json(browsePayload(new URL(request.url()), 'TV'));
    }

    if (path === '/watchlist/count') return json({ count: watchlistRows.length });
    if (path === '/watchlist') {
      if (method === 'PUT') {
        const body = JSON.parse(request.postData() ?? '{}');
        return json({
          id: 99,
          itemType: body.mediaType,
          mediaType: body.mediaType === 'MOVIE' ? 'MOVIE' : 'TV',
          tmdbId: body.tmdbId,
          title: 'Trending Movie',
          subtitle: null,
          posterUrl: null,
          releaseDate: '2024-01-01',
          rating: 7.5,
          addedAt: new Date(0).toISOString(),
          detailId: body.tmdbId,
          seasonNumber: body.seasonNumber ?? null,
          episodeNumber: body.episodeNumber ?? null,
        }, 201);
      }
      const type = new URL(request.url()).searchParams.get('itemType');
      const items = type ? watchlistRows.filter(row => row.itemType === type) : watchlistRows;
      return json(paged(items));
    }
    if (path.startsWith('/watchlist/')) {
      const id = Number(path.split('/')[2]);
      const index = watchlistRows.findIndex(row => row.id === id);
      if (index >= 0) watchlistRows.splice(index, 1);
      return route.fulfill({ status: 204, body: '' });
    }

    if (path === '/reviews' && method === 'GET') {
      return json({
        ...paged([publicReview]),
        summary: { count: 1, averageScore: 9 },
      });
    }

    if (path.startsWith('/movies/trending')) return json(paged([movieCard(1, 'Trending Movie')]));
    if (path.startsWith('/movies/popular')) return json(paged([movieCard(2, 'Popular Movie')]));
    if (path.startsWith('/movies/top-rated')) return json(paged([movieCard(4, 'Top Rated Movie')]));
    if (path.startsWith('/movies/upcoming')) return json(paged([movieCard(5, 'Upcoming Movie')]));
    const movieMatch = path.match(/^\/movies\/(\d+)$/);
    if (movieMatch) {
      const id = Number(movieMatch[1]);
      const personal = authorised ? personalState('MOVIE', id) : null;
      return json(details(id, id === 1 ? 'Trending Movie' : `Movie ${id}`, 'MOVIE', personal));
    }

    if (path.startsWith('/tv/trending')) return json(paged([tvCard(1, 'Trending Show')]));
    if (path.startsWith('/tv/popular')) return json(paged([tvCard(2, 'Popular Show')]));
    if (path.startsWith('/tv/top-rated')) return json(paged([tvCard(4, 'Top Rated Show')]));
    if (path.startsWith('/tv/on-the-air')) return json(paged([tvCard(5, 'On Air Show')]));
    if (/^\/tv\/\d+\/seasons/.test(path)) return json([]);
    const tvMatch = path.match(/^\/tv\/(\d+)$/);
    if (tvMatch) {
      const id = Number(tvMatch[1]);
      const personal = authorised ? personalState('TV', id) : null;
      return json(details(id, `TV Show ${id}`, 'TV', personal));
    }

    if (path.startsWith('/search/all')) {
      return json(paged([
        movieCard(3, 'Batman Begins'),
        tvCard(3, 'Batman: The Series'),
        personCard(3, 'Christian Bale'),
      ]));
    }
    if (path.startsWith('/search/movie')) return json(paged([movieCard(3, 'Batman Begins')]));
    if (path.startsWith('/search/tv')) return json(paged([tvCard(3, 'Batman: The Series')]));
    if (path.startsWith('/person/')) return json(personDetails);

    return json({ message: `Unmocked API path: ${method} ${path}` }, 404);
  });
}

async function signIn(page: Page): Promise<void> {
  await page.getByLabel('Email').fill('test@example.com');
  await page.getByLabel('Password').fill('password123');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}

function watch401s(page: Page): number[] {
  const statuses: number[] = [];
  page.on('response', response => {
    if (response.url().includes('/api/') && response.status() === 401) {
      statuses.push(response.status());
    }
  });
  return statuses;
}

test('guest public discovery, details, people, lists and legacy redirects', async ({ page }) => {
  await mockApi(page);
  const unauthorized = watch401s(page);

  await page.goto('/');
  await expect(page.locator('nav').first()).toHaveCSS('position', 'absolute');
  await expect(page.getByRole('heading', { name: "Track films & shows you've watched." })).toBeVisible();
  await expect(page.locator('.hero-credit')).toContainText('Featured: Trending Movie (2024)');
  await expect(page.locator('.hero-credit')).toContainText('Directed by Test Director');
  await expect(page.locator('app-guest-landing app-media-card')).toHaveCount(6);
  await expect(page.locator('.feature-card')).toHaveCount(5);
  await expect(page.locator('app-guest-landing .rating-pill')).toHaveCount(0);
  await expect(page.getByRole('link', { name: /Get Started — Create Account/ })).toBeVisible();

  await page.locator('.top-links').getByRole('link', { name: 'Films', exact: true }).click();
  await expect(page).toHaveURL(/\/films$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Browse Films');
  await expect(page.getByRole('heading', { name: 'Popular Films This Week' })).toBeVisible();
  await expect(page.locator('[data-testid="catalog-grid"]').getByText('Weekly Film 1')).toBeVisible();

  await page.goto('/movies/top-rated?page=1');
  await expect(page).toHaveURL(/\/films\?.*sortBy=vote_average.desc/);
  await expect(page).not.toHaveURL(/category=/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Discover Films');
  await expect(page.getByText('Top Rated Movie')).toBeVisible();

  await page.goto('/movies/details/1');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Trending Movie\s+2024/);
  await expect(page.getByText('A test overview')).toBeVisible();
  await expect(page.getByText('Public Reviewer')).toBeVisible();
  await expect(page.locator('.guest-panel')).toBeVisible();
  await expect(page.locator('app-detail-action-panel app-watchlist-button')).toHaveCount(0);

  await page.goto('/tv/details/2');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/TV Show 2\s+2024/);
  await expect(page.locator('.guest-panel')).toBeVisible();

  await page.goto('/person/3');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Christian Bale');

  await page.goto('/lists');
  await expect(page.getByRole('heading', { name: 'Lists are coming soon' })).toBeVisible();
  expect(unauthorized).toEqual([]);
});

test('navbar autocomplete supports grouped results, keyboard navigation and full search', async ({ page }) => {
  await mockApi(page);
  const unauthorized = watch401s(page);
  const search = page.getByRole('combobox');

  await page.goto('/');
  await search.fill('bat');
  await expect(page.getByRole('option').filter({ hasText: 'Batman Begins' })).toBeVisible();
  await expect(page.getByRole('option').filter({ hasText: 'Batman: The Series' })).toBeVisible();
  await expect(page.getByRole('option').filter({ hasText: 'Christian Bale' })).toBeVisible();

  await search.press('ArrowDown');
  await search.press('ArrowDown');
  await search.press('Enter');
  await expect(page).toHaveURL(/\/tv\/details\/3$/);

  await page.goto('/');
  await page.getByRole('combobox').fill('bat');
  await page.getByRole('combobox').press('Enter');
  await expect(page).toHaveURL(/\/search\?q=bat/);
  await expect(page.getByText('Batman Begins')).toBeVisible();
  await expect(page.getByText('Christian Bale')).toBeVisible();
  expect(unauthorized).toEqual([]);
});

test('member sign in returns to details and retains member navigation', async ({ page }) => {
  await mockApi(page);

  await page.goto('/movies/details/1');
  await page.locator('.guest-panel').getByRole('link', { name: 'Sign In', exact: true }).click();
  await expect(page).toHaveURL(/\/login\?returnUrl=%2Fmovies%2Fdetails%2F1/);
  await signIn(page);

  await expect(page).toHaveURL(/\/movies\/details\/1$/);
  await expect(page.getByRole('button', { name: 'Add to watchlist' })).toBeVisible();
  const account = page.getByRole('button', { name: /Test User/ });
  await expect(account).toBeVisible();
  await expect(page.getByRole('button', { name: '+ LOG', exact: true })).toHaveCount(0);

  await account.click();
  await expect(page.locator('.diary-link')).toBeEnabled();
  await expect(page.locator('.diary-link')).toHaveAttribute('href', '/diary');
  await page.getByRole('button', { name: 'Sign Out', exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('link', { name: 'Sign In', exact: true }).first()).toBeVisible();

  await page.goto('/profile');
  await expect(page).toHaveURL(/\/login\?returnUrl=%2Fprofile/);
});

test('member home shows trending and recent activity without the marketing grid', async ({ page }) => {
  await mockApi(page);

  await page.goto('/login');
  await signIn(page);

  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator('nav').first()).toHaveCSS('position', 'sticky');
  await expect(page.getByRole('heading', { name: 'Welcome back, Test User.' })).toBeVisible();
  await expect(page.locator('app-member-home')).toBeVisible();
  await expect(page.locator('app-guest-landing')).toHaveCount(0);
  await expect(page.locator('.feature-card')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Popular Films This Week' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Popular Shows This Week' })).toBeVisible();
  await expect(page.locator('.activity-card')).toHaveCount(2);
  await expect(page.locator('.activity-card').first()).toContainText('Rated Movie');
  await expect(page.locator('.activity-card').first()).toContainText('4.5 ★');
  await expect(page.locator('[data-phase4-hook]')).toHaveCount(2);

  const account = page.getByRole('button', { name: /Test User/ });
  await account.click();
  await page.getByRole('button', { name: 'Sign Out', exact: true }).click();
  await expect(page.getByRole('heading', { name: "Track films & shows you've watched." })).toBeVisible();
});

test('member home shows a browse prompt when activity is empty', async ({ page }) => {
  await mockApi(page, { activity: [] });

  await page.goto('/login');
  await signIn(page);

  await expect(page.getByText('Rate or review a title and it will appear here.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Browse Films', exact: true })).toBeVisible();
  await expect(page.locator('.activity-card')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Popular Films This Week' })).toBeVisible();
});

test('create account preserves the originating browse URL', async ({ page }) => {
  await mockApi(page);

  await page.goto('/films?category=top-rated');
  await expect(page).toHaveURL(/\/films\?sortBy=vote_average.desc$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Discover Films');
  await page.getByRole('link', { name: 'Create Account', exact: true }).click();
  await expect(page).toHaveURL(/\/register\?returnUrl=%2Ffilms%3FsortBy%3Dvote_average.desc$/);

  await page.getByLabel('Display name').fill('Test User');
  await page.getByLabel('Email').fill('test@example.com');
  await page.getByLabel('Password').fill('password123');
  await page.getByRole('button', { name: 'Create account', exact: true }).click();

  await expect(page).toHaveURL(/\/films\?sortBy=vote_average.desc$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Discover Films');
  await expect(page.getByRole('button', { name: 'Remove filter Highest Rated' })).toBeVisible();
});

test('watchlist page filters, removes and keeps state in the URL', async ({ page }) => {
  await mockApi(page);

  await page.goto('/watchlist');
  await expect(page).toHaveURL(/\/login\?returnUrl=%2Fwatchlist/);
  await signIn(page);
  await expect(page).toHaveURL(/\/watchlist$/);

  await expect(page.getByRole('heading', { name: 'My Watchlist' })).toBeVisible();
  await expect(page.getByText('2 saved titles')).toBeVisible();
  await expect(page.getByText('Saved Movie')).toBeVisible();
  await expect(page.getByText('Breaking Bad — Pilot')).toBeVisible();
  await expect(page.locator('app-watchlist-card')).toHaveCount(2);
  await expect(page.locator('app-watchlist-card [data-poster-actions]')).toHaveCount(0);
  await expect(page.locator('.watchlist-link .nav-count')).toHaveText('2');

  await page.getByRole('button', { name: 'Episodes', exact: true }).click();
  await expect(page).toHaveURL(/[?&]type=EPISODE/);
  await expect(page.getByText('Saved Movie')).toHaveCount(0);
  await expect(page.getByText('Breaking Bad — Pilot')).toBeVisible();

  await page.getByRole('button', { name: 'All', exact: true }).click();
  await expect(page).not.toHaveURL(/type=/);
  await expect(page.getByText('Saved Movie')).toBeVisible();

  await page.getByLabel('Sort by').selectOption('title');
  await expect(page).toHaveURL(/[?&]sortBy=title/);
  await expect(page).toHaveURL(/[?&]sortOrder=asc/);

  await page.getByRole('button', { name: 'Remove Saved Movie from watchlist' }).click();
  await expect(page.getByText('Saved Movie')).toHaveCount(0);
  await expect(page.getByText('1 saved title')).toBeVisible();
  await expect(page.locator('.watchlist-link .nav-count')).toHaveText('1');
});

test('mobile guest header keeps search reachable from the bottom bar', async ({ page }) => {
  await mockApi(page);
  const unauthorized = watch401s(page);
  await page.setViewportSize({ width: 375, height: 812 });

  await page.goto('/');
  await expect(page.getByRole('heading', { name: "Track films & shows you've watched." })).toBeVisible();
  await expect(page.getByRole('link', { name: /Get Started — Create Account/ })).toBeVisible();
  await expect(page.locator('.top-links').getByRole('link', { name: 'Reviews', exact: true })).toBeVisible();
  await expect(page.locator('.top-links').getByRole('link', { name: 'Journal', exact: true })).toBeVisible();
  await page.locator('.bottom-nav a[href="/search"]').click();
  await expect(page).toHaveURL(/\/search$/);
  await page.locator('#search-query').fill('bat');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(page.getByRole('link', { name: /Christian Bale/ }).first()).toBeVisible();
  await page.getByRole('link', { name: /Christian Bale/ }).first().click();
  await expect(page).toHaveURL(/\/person\/3$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Christian Bale');
  expect(unauthorized).toEqual([]);
});

test('default Films browse omits implicit params and shares one weekly feed across hero and grid', async ({ page }) => {
  const requests = recordRequests(page, '/api/movies/browse');
  await mockApi(page);
  const unauthorized = watch401s(page);

  await page.goto('/films');

  await expect(page.getByRole('heading', { name: 'Popular Films This Week' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Recently Reviewed on Kino' })).toBeVisible();
  await expect(page.getByText('Public Reviewer', { exact: true })).toBeVisible();
  const grid = page.locator('[data-testid="catalog-grid"]');
  await expect(grid.locator('app-media-card')).toHaveCount(6);
  await expect(page.locator('.hero-feature h3')).toHaveText('Weekly Film 1');
  await expect(grid.locator('app-media-card').first()).toContainText('Weekly Film 1');
  await expect(page.locator('.rating-pill')).toHaveCount(0);

  expect(requests).toHaveLength(1);
  const initial = new URL(requests[0]);
  expect(Object.fromEntries(initial.searchParams.entries())).toEqual({ page: '1' });
  expect(initial.searchParams.has('popularWindow')).toBe(false);
  expect(initial.searchParams.has('sortBy')).toBe(false);
  expect(unauthorized).toEqual([]);
});

test('Sci-Fi, 2020s and Highest Rated send canonical params, paginate and survive reload/back/forward', async ({ page }) => {
  const requests = recordRequests(page, '/api/movies/browse');
  await mockApi(page);
  await page.goto('/films');
  await expect(page.locator('[data-testid="weekly-hero"]')).toBeVisible();

  await page.locator('#film-filters-genre-trigger').click();
  await page.locator('#film-filters-genre-panel').getByRole('button', { name: 'Science Fiction', exact: true }).click();
  await expect(page).toHaveURL(/[?&]genreId=878/);

  await page.locator('#film-filters-date-trigger').click();
  await page.locator('#film-filters-date-panel').getByRole('button', { name: '2020s', exact: true }).click();
  await expect(page).toHaveURL(/[?&]decade=2020/);

  const highestResponse = page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.pathname === '/api/movies/browse'
      && url.searchParams.get('genreId') === '878'
      && url.searchParams.get('decade') === '2020'
      && url.searchParams.get('sortBy') === 'vote_average.desc';
  });
  await page.locator('#film-filters-rating-trigger').click();
  await page.locator('#film-filters-rating-panel').getByRole('button', { name: /Highest Rated/ }).click();
  const highest = new URL((await highestResponse).request().url());

  expect(highest.searchParams.get('genreId')).toBe('878');
  expect(highest.searchParams.get('decade')).toBe('2020');
  expect(highest.searchParams.get('sortBy')).toBe('vote_average.desc');
  expect(highest.searchParams.get('page')).toBe('1');
  expect(highest.searchParams.has('popularWindow')).toBe(false);
  expect(highest.searchParams.has('minRating')).toBe(false);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Discover Films');
  await expect(page.locator('.results-count')).toHaveText('42 films found');
  await expect(page.getByRole('button', { name: 'Remove filter Science Fiction' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Remove filter 2020s' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Remove filter Highest Rated' })).toBeVisible();
  await expect(page.locator('[data-testid="weekly-hero"]')).toHaveCount(0);
  await expect(page.locator('[data-testid="recent-reviews"]')).toHaveCount(0);

  const page2Response = page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.pathname === '/api/movies/browse'
      && url.searchParams.get('page') === '2'
      && url.searchParams.get('genreId') === '878'
      && url.searchParams.get('decade') === '2020'
      && url.searchParams.get('sortBy') === 'vote_average.desc';
  });
  await page.locator('.pager').getByRole('button', { name: /Next/ }).click();
  await page2Response;
  await expect(page).toHaveURL(/[?&]page=2/);
  await expect(page.locator('.pager')).toContainText('Page 2 / 3');
  await expect(page.locator('[data-testid="catalog-grid"]')).toContainText('Page 2');

  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Discover Films');
  await expect(page.locator('.pager')).toContainText('Page 2 / 3');
  await expect(page.getByRole('button', { name: 'Remove filter Science Fiction' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Remove filter 2020s' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Remove filter Highest Rated' })).toBeVisible();

  await page.goBack();
  await expect(page).not.toHaveURL(/[?&]page=2/);
  await expect(page.locator('.pager')).toContainText('Page 1 / 3');
  await page.goForward();
  await expect(page).toHaveURL(/[?&]page=2/);
  await expect(page.locator('.pager')).toContainText('Page 2 / 3');

  const restored = new URL(requests[requests.length - 1]);
  expect(restored.searchParams.get('genreId')).toBe('878');
  expect(restored.searchParams.get('decade')).toBe('2020');
  expect(restored.searchParams.get('sortBy')).toBe('vote_average.desc');
  expect(restored.searchParams.get('page')).toBe('2');
});

test('Shows uses the TV browse and genre endpoints with scoped quick search', async ({ page }) => {
  const browseRequests = recordRequests(page, '/api/tv/browse');
  const genreRequests = recordRequests(page, '/api/tv/genres');
  await mockApi(page);

  await page.goto('/shows');

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Browse Shows');
  await expect(page.getByRole('heading', { name: 'Popular Shows This Week' })).toBeVisible();
  await expect(page.locator('[data-testid="catalog-grid"] app-media-card')).toHaveCount(6);
  await expect(page.locator('#browse-show-search')).toHaveAttribute('placeholder', 'Find a show');
  expect(genreRequests.length).toBeGreaterThan(0);
  expect(browseRequests).toHaveLength(1);
  const initial = new URL(browseRequests[0]);
  expect(Object.fromEntries(initial.searchParams.entries())).toEqual({ page: '1' });
});

test('legacy bookmarks normalize losslessly and conflicts never call browse', async ({ page }) => {
  const movieRequests = recordRequests(page, '/api/movies/browse');
  const tvRequests = recordRequests(page, '/api/tv/browse');
  await mockApi(page);

  await page.goto('/movies/trending?page=2&sortBy=date&sortOrder=desc&campaign=abc');
  await expect(page).toHaveURL(/\/films\?.*popularWindow=week/);
  await expect(page).toHaveURL(/[?&]sortBy=primary_release_date.desc/);
  await expect(page).toHaveURL(/[?&]page=2/);
  await expect(page).toHaveURL(/[?&]campaign=abc/);
  await expect(page).not.toHaveURL(/category=|sortOrder=/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Discover Films');
  const trending = new URL(movieRequests[movieRequests.length - 1]);
  expect(trending.searchParams.get('popularWindow')).toBe('week');
  expect(trending.searchParams.get('sortBy')).toBe('primary_release_date.desc');
  expect(trending.searchParams.get('page')).toBe('2');
  expect(trending.searchParams.has('campaign')).toBe(false);

  await page.goto('/films?sortBy=rating&page=3');
  await expect(page).toHaveURL(/[?&]sortBy=vote_average.asc/);
  await expect(page).toHaveURL(/[?&]page=3/);
  const rating = new URL(movieRequests[movieRequests.length - 1]);
  expect(rating.searchParams.get('sortBy')).toBe('vote_average.asc');
  expect(rating.searchParams.get('page')).toBe('3');

  await page.goto('/films?yearFrom=2000&yearTo=2009&page=2');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Discover Films');
  const range = new URL(movieRequests[movieRequests.length - 1]);
  expect(range.searchParams.get('yearFrom')).toBe('2000');
  expect(range.searchParams.get('yearTo')).toBe('2009');

  await page.goto('/shows?category=on-the-air&page=2');
  await expect(page).toHaveURL(/[?&]category=on-the-air/);
  await expect(page.getByText('On Air Show · Page 2')).toBeVisible();
  const onAir = new URL(tvRequests[tvRequests.length - 1]);
  expect(onAir.searchParams.get('category')).toBe('on-the-air');
  expect(onAir.searchParams.get('page')).toBe('2');

  const requestCount = movieRequests.length;
  await page.goto('/films?yearFrom=2000&yearTo=2009&decade=2020');
  await expect(page.getByRole('alert')).toContainText('Check your browse URL');
  expect(movieRequests).toHaveLength(requestCount);
});

test('scoped quick search hands off movie/tv tabs and Search restores them on back/forward', async ({ page }) => {
  await mockApi(page);

  await page.goto('/films');
  const filmSearch = page.locator('#browse-film-search');
  await filmSearch.fill('bat');
  await expect(page.getByRole('option').filter({ hasText: 'Batman Begins' })).toBeVisible();
  await filmSearch.press('Enter');
  await expect(page).toHaveURL(/\/search\?q=bat&tab=movie$/);
  await expect(page.getByRole('button', { name: 'Films', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('app-search').getByText('Batman Begins')).toBeVisible();
  await expect(page.locator('app-search').getByText('Christian Bale')).toHaveCount(0);

  await page.goto('/shows');
  const showSearch = page.locator('#browse-show-search');
  await showSearch.fill('bat');
  await expect(page.getByRole('option').filter({ hasText: 'Batman: The Series' })).toBeVisible();
  await page.getByRole('button', { name: /See all results for/ }).click();
  await expect(page).toHaveURL(/\/search\?q=bat&tab=tv$/);
  await expect(page.getByRole('button', { name: 'Shows', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('app-search').getByText('Batman: The Series')).toBeVisible();

  await page.getByRole('button', { name: 'Films', exact: true }).click();
  await expect(page).toHaveURL(/[?&]tab=movie/);
  await expect(page.locator('app-search').getByText('Batman Begins')).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/[?&]tab=tv/);
  await expect(page.getByRole('button', { name: 'Shows', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.goForward();
  await expect(page).toHaveURL(/[?&]tab=movie/);
  await expect(page.getByRole('button', { name: 'Films', exact: true })).toHaveAttribute('aria-pressed', 'true');
});

test('recent review failure hides only the supplemental strip', async ({ page }) => {
  await mockApi(page, { recent: 'error' });

  await page.goto('/films');

  await expect(page.locator('[data-testid="catalog-grid"] app-media-card')).toHaveCount(6);
  await expect(page.locator('[data-testid="recent-reviews"]')).toHaveCount(0);
  await expect(page.locator('.retry-btn')).toHaveCount(0);
});

test('375px browse layout has two columns, accessible panels and no page overflow', async ({ page }) => {
  await mockApi(page);
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/films');
  await expect(page.locator('[data-testid="catalog-grid"]')).toBeVisible();

  expect(await catalogColumns(page)).toBe(2);
  const dimensions = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(dimensions.scrollWidth).toBeLessThanOrEqual(dimensions.innerWidth);
  await expect(page.locator('#browse-film-search')).toBeVisible();

  const trigger = page.locator('#film-filters-date-trigger');
  await trigger.click();
  const panel = page.locator('#film-filters-date-panel');
  await expect(panel).toBeVisible();
  const box = await panel.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(375);
  await page.keyboard.press('Escape');
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');

  await page.setViewportSize({ width: 500, height: 812 });
  await expect.poll(() => catalogColumns(page)).toBe(3);
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect.poll(() => catalogColumns(page)).toBe(6);
});

function recordRequests(page: Page, path: string): string[] {
  const requests: string[] = [];
  page.on('request', request => {
    if (new URL(request.url()).pathname === path) requests.push(request.url());
  });
  return requests;
}

async function catalogColumns(page: Page): Promise<number> {
  return page.locator('[data-testid="catalog-grid"]').evaluate(element => {
    const columns = getComputedStyle(element).gridTemplateColumns;
    return columns.split(' ').filter(Boolean).length;
  });
}
