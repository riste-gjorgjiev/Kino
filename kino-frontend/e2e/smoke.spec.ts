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
  watchedOn: '2026-12-17',
  rewatch: false,
  createdAt: '2026-12-17T20:00:00Z',
  updatedAt: '2026-12-17T20:00:00Z',
  mine: false,
  detailId: 1,
  seasonNumber: null,
  episodeNumber: null,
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
  credits: [],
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

async function mockApi(page: Page, options: { activity?: unknown[] } = {}): Promise<void> {
  const watchlistRows = [savedMovie, savedEpisode];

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

    const privatePath = path.startsWith('/watchlist')
      || path.startsWith('/favorites')
      || path.startsWith('/ratings')
      || path.startsWith('/profile')
      || path.startsWith('/watched')
      || path.startsWith('/logs')
      || path === '/home/activity'
      || path === '/reviews/mine'
      || path === '/reviews/count'
      || (path === '/reviews' && method !== 'GET');
    if (privatePath && !authorised) return unauthorized();

    if (path === '/home/landing' && method === 'GET') return json(homeLanding);
    if (path === '/home/activity' && method === 'GET') {
      return json(options.activity ?? homeActivity);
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
      const personal = authorised ? { inWatchlist: false, favorite: false, rating: null } : null;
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
      const personal = authorised ? { inWatchlist: false, favorite: false, rating: null } : null;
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
  await expect(page.locator('.feature-card')).toHaveCount(6);
  await expect(page.locator('app-guest-landing .rating-pill')).toHaveCount(0);
  await expect(page.getByRole('link', { name: /Get Started — Create Account/ })).toBeVisible();

  await page.getByRole('link', { name: 'Films', exact: true }).click();
  await expect(page).toHaveURL(/\/films$/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Movies · Popular');
  await expect(page.getByText('Popular Movie')).toBeVisible();

  await page.goto('/movies/top-rated?page=1&sortBy=rating');
  await expect(page).toHaveURL(/\/films\?.*category=top-rated/);
  await expect(page).toHaveURL(/[?&]sortBy=rating/);
  await expect(page.getByText('Top Rated Movie')).toBeVisible();

  await page.goto('/movies/details/1');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Trending Movie');
  await expect(page.getByText('A test overview')).toBeVisible();
  await expect(page.getByText('Public Reviewer')).toBeVisible();
  await expect(page.locator('.guest-actions')).toBeVisible();
  await expect(page.locator('.actions app-watchlist-button')).toHaveCount(0);

  await page.goto('/tv/details/2');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('TV Show 2');
  await expect(page.locator('.guest-actions')).toBeVisible();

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
  await page.locator('.guest-actions').getByRole('link', { name: 'Sign In', exact: true }).click();
  await expect(page).toHaveURL(/\/login\?returnUrl=%2Fmovies%2Fdetails%2F1/);
  await signIn(page);

  await expect(page).toHaveURL(/\/movies\/details\/1$/);
  await expect(page.getByRole('button', { name: 'Add to watchlist' })).toBeVisible();
  const account = page.getByRole('button', { name: /Test User/ });
  await expect(account).toBeVisible();
  await expect(page.getByRole('button', { name: '+ LOG', exact: true })).toHaveCount(0);

  await account.hover();
  await expect(page.getByRole('button', { name: /Diary/ })).toBeDisabled();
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
  await account.hover();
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
  await page.getByRole('link', { name: 'Create Account', exact: true }).click();
  await expect(page).toHaveURL(/\/register\?returnUrl=%2Ffilms%3Fcategory%3Dtop-rated/);

  await page.getByLabel('Display name').fill('Test User');
  await page.getByLabel('Email').fill('test@example.com');
  await page.getByLabel('Password').fill('password123');
  await page.getByRole('button', { name: 'Create account', exact: true }).click();

  await expect(page).toHaveURL(/\/films\?category=top-rated/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Movies · Top Rated');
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

test('mobile guest header keeps inline search usable', async ({ page }) => {
  await mockApi(page);
  const unauthorized = watch401s(page);
  await page.setViewportSize({ width: 375, height: 812 });

  await page.goto('/');
  await expect(page.getByRole('heading', { name: "Track films & shows you've watched." })).toBeVisible();
  await expect(page.getByRole('link', { name: /Get Started — Create Account/ })).toBeVisible();
  const search = page.getByRole('combobox');
  await expect(search).toBeVisible();
  await search.fill('bat');
  await expect(page.getByRole('option').filter({ hasText: 'Christian Bale' })).toBeVisible();
  await page.getByRole('option').filter({ hasText: 'Christian Bale' }).click();
  await expect(page).toHaveURL(/\/person\/3$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Christian Bale');
  expect(unauthorized).toEqual([]);
});
