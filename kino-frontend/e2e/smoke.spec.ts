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

/** Route handler that records routes needing a token and replays mocks when one is present. */
async function mockApi(page: Page, options: { requireAuthFor?: RegExp } = {}): Promise<void> {
  await page.route('**/api/**', async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace(/^\/api/, '');
    const json = async (body: unknown) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(body)
      });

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
      return json(paged([]));
    }
    if (path.startsWith('/watchlist/')) {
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
  await expect(page.getByText('Trending Movie', { exact: true })).toBeVisible();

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
  await expect(page.getByText('Test User')).toBeVisible();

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
