import { expect, test, Page } from '@playwright/test';

const movieCard = (id: number, title: string) => ({
  id,
  mediaType: 'MOVIE',
  title,
  posterUrl: null,
  rating: 7.5,
  date: '2024-01-01'
});

const movieDetails = (id: number, title: string) => ({
  id,
  mediaType: 'MOVIE',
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
  personal: null
});

const paged = (items: unknown[]) => ({
  page: 1,
  totalPages: 1,
  items,
  totalResults: items.length
});

const AUTH_UNAUTHORISED = { status: 401, message: 'Authentication required' };

/** JWT-shaped token with a far-future expiry so the SPA considers the session live. */
function fakeAccessToken(): string {
  const payload = Buffer.from(
    JSON.stringify({ sub: '1', exp: Math.floor(Date.now() / 1000) + 3600 })
  ).toString('base64url');
  return `header.${payload}.signature`;
}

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

/** Route handler that records routes needing a token and replays mocks when one is present. */
async function mockApi(page: Page, options: { requireAuthFor?: RegExp } = {}): Promise<void> {
  const watchlistRows = [savedMovie, savedEpisode];

  await page.route('**/api/**', async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace(/^\/api/, '');
    const json = async (body: unknown) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(body)
      });

    if (path === '/watchlist/count') {
      return json({ count: watchlistRows.length });
    }
    if (path === '/watchlist') {
      if (request.method() === 'PUT') {
        const body = JSON.parse(request.postData() ?? '{}');
        return route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify({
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
          }),
        });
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

    if (path.startsWith('/auth/')) {
      return json({
        accessToken: fakeAccessToken(),
        refreshToken: 'refresh-token',
        expiresInSeconds: 900,
        refreshExpiresInSeconds: 2592000,
        user: { id: 1, email: 'test@example.com', displayName: 'Test User', role: 'USER', createdAt: new Date(0).toISOString() }
      });
    }

    if (options.requireAuthFor?.test(path)) {
      const authorization = request.headers()['authorization'];
      if (!authorization?.startsWith('Bearer ')) {
        return route.fulfill({
          status: 401,
          contentType: 'application/json',
          body: JSON.stringify(AUTH_UNAUTHORISED)
        });
      }
      return json(paged([movieCard(2, 'Members Movie')]));
    }

    if (path.startsWith('/movies/trending')) {
      return json(paged([movieCard(1, 'Trending Movie')]));
    }
    if (path.startsWith('/tv/trending')) {
      return json(paged([]));
    }
    if (path.startsWith('/movies/popular')) {
      return json(paged([movieCard(2, 'Popular Movie')]));
    }
    if (path.startsWith('/search/all')) {
      return json(paged([movieCard(3, 'Batman Begins')]));
    }
    if (/^\/movies\/\d+$/.test(path)) {
      return json(movieDetails(1, 'Trending Movie'));
    }

    return route.fulfill({
      status: 404,
      contentType: 'application/json',
      body: JSON.stringify({ message: `Unmocked API path: ${path}` })
    });
  });
}

test('smoke: home → details → list → search', async ({ page }) => {
  await mockApi(page);

  await page.goto('/');
  await expect(page.locator('app-media-card').first()).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Trending Movie', exact: true })).toBeVisible();

  await page.locator('app-media-carousel app-media-card').first().click();
  await expect(page).toHaveURL(/\/movies\/details\/1$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Trending Movie');
  await expect(page.getByText('A test overview')).toBeVisible();

  await page.goto('/movies/popular');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Movies · Popular');
  await expect(page.getByText('Popular Movie')).toBeVisible();

  await page.goto('/search');
  await page.getByPlaceholder('Search movies or TV...').fill('batman');
  await page.getByRole('button', { name: 'Search' }).click();
  await expect(page.getByText('Batman Begins')).toBeVisible();
});

test('smoke: sign in, guarded route keeps the session, sign out', async ({ page }) => {
  await mockApi(page, { requireAuthFor: /^\/movies\/popular$/ });

  // Guarded page while signed out → redirected to /login with a return URL.
  await page.goto('/profile');
  await expect(page).toHaveURL(/\/login\?returnUrl=%2Fprofile/);
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();

  await page.getByLabel('Email').fill('test@example.com');
  await page.getByLabel('Password').fill('password123');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('button', { name: /Test User/ })).toBeVisible();

  // Authenticated API calls now carry the bearer token (mock returns 200 only with it).
  await page.goto('/movies/popular');
  await expect(page.getByText('Members Movie')).toBeVisible();

  // Saving and unsaving a title from its details page.
  await page.goto('/movies/details/1');
  const saveButton = page.getByRole('button', { name: 'Add to watchlist' });
  await expect(saveButton).toBeVisible();
  await saveButton.click();
  await expect(page.getByRole('button', { name: 'Remove from watchlist' })).toBeVisible();

  // Sign out from the account menu returns to home and hides the account.
  await page.getByRole('button', { name: /Test User/ }).hover();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible();

  // And the guarded route is blocked again.
  await page.goto('/profile');
  await expect(page).toHaveURL(/\/login/);
});

test('smoke: watchlist page filters, removes and keeps state in the URL', async ({ page }) => {
  await mockApi(page);

  // Signed out, the page is guarded.
  await page.goto('/watchlist');
  await expect(page).toHaveURL(/\/login\?returnUrl=%2Fwatchlist/);

  await page.getByLabel('Email').fill('test@example.com');
  await page.getByLabel('Password').fill('password123');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/watchlist$/);

  // Both saved titles, with the count in the nav.
  await expect(page.getByRole('heading', { name: 'My Watchlist' })).toBeVisible();
  await expect(page.getByText('2 saved titles')).toBeVisible();
  await expect(page.getByText('Saved Movie')).toBeVisible();
  await expect(page.getByText('Breaking Bad — Pilot')).toBeVisible();
  await expect(page.locator('.watchlist-link .nav-count')).toHaveText('2');

  // Type filter is URL state.
  await page.getByRole('button', { name: 'Episodes', exact: true }).click();
  await expect(page).toHaveURL(/[?&]type=EPISODE/);
  await expect(page.getByText('Saved Movie')).toHaveCount(0);
  await expect(page.getByText('Breaking Bad — Pilot')).toBeVisible();

  // Back to all: type param removed.
  await page.getByRole('button', { name: 'All', exact: true }).click();
  await expect(page).not.toHaveURL(/type=/);
  await expect(page.getByText('Saved Movie')).toBeVisible();

  // Sorting is URL state too.
  await page.getByLabel('Sort by').selectOption('title');
  await expect(page).toHaveURL(/[?&]sortBy=title/);
  await expect(page).toHaveURL(/[?&]sortOrder=asc/);

  // Removing a row drops it from the grid and from the count.
  await page.getByRole('button', { name: 'Remove Saved Movie from watchlist' }).click();
  await expect(page.getByText('Saved Movie')).toHaveCount(0);
  await expect(page.getByText('1 saved title')).toBeVisible();
  await expect(page.locator('.watchlist-link .nav-count')).toHaveText('1');
});
