import { expect, test, Page } from '@playwright/test';

const movieTarget = { mediaType: 'MOVIE', tmdbId: 550 };
const snapshot = {
  title: 'Fight Club', subtitle: null, posterUrl: null, releaseDate: '1999-10-15', rating: 8.4,
};

function fakeAccessToken(): string {
  const payload = Buffer.from(JSON.stringify({ sub: '1', exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url');
  return `header.${payload}.signature`;
}

const authResponse = () => ({
  accessToken: fakeAccessToken(), refreshToken: 'refresh', expiresInSeconds: 900, refreshExpiresInSeconds: 2592000,
  user: { id: 1, email: 'test@example.com', displayName: 'Test User', role: 'USER', createdAt: '2026-01-01T00:00:00Z' },
});

function details(mediaType: 'MOVIE' | 'TV', id: number, title: string, personal: unknown) {
  return {
    id, mediaType, title, tagline: null, overview: 'Overview', posterUrl: null, backdropUrl: null,
    rating: 8.4, date: mediaType === 'MOVIE' ? '1999-10-15' : '2008-01-20', genres: [], runtimeMinutes: 120,
    status: 'Released', originalLanguage: 'en', creator: null, directors: [], cast: [], videos: [],
    keywords: [], recommendations: [], personal,
  };
}

async function mockApi(page: Page, options: { failLogs?: boolean } = {}) {
  const state = {
    personal: { inWatchlist: true, favorite: false, rating: null as number | null, watched: false, logCount: 0 },
    episodePersonal: { inWatchlist: false, favorite: false, rating: null as number | null, watched: false, logCount: 0 },
    watchlistCount: 1,
    favoriteCount: 0,
    reviews: [] as Array<Record<string, unknown>>,
    logRequests: [] as Array<Record<string, unknown>>,
    ratingRequests: 0,
  };

  await page.route('**/api/**', async route => {
    const request = route.request();
    const method = request.method();
    const url = new URL(request.url());
    const path = url.pathname.replace(/^\/api/, '');
    const authorised = request.headers()['authorization']?.startsWith('Bearer ') ?? false;
    const json = (body: unknown, status = 200) => route.fulfill({
      status, contentType: 'application/json', body: JSON.stringify(body),
    });
    const body = method === 'POST' || method === 'PUT' ? JSON.parse(request.postData() ?? '{}') : {};

    if (path === '/auth/login' || path === '/auth/register') return json(authResponse());
    if (path === '/auth/refresh') return json(authResponse());
    if (path === '/auth/logout') return route.fulfill({ status: 204, body: '' });
    if (path === '/watchlist/count') return json({ count: state.watchlistCount });
    if (path === '/favorites/count') return json({ count: state.favoriteCount });
    if (path === '/movies/550') return json(details('MOVIE', 550, 'Fight Club', authorised ? state.personal : null));
    if (path === '/tv/1396') return json(details('TV', 1396, 'Breaking Bad', authorised ? state.episodePersonal : null));
    if (path === '/reviews' && method === 'GET') {
      return json({
        page: 1, totalPages: 1, totalResults: state.reviews.length, items: state.reviews,
        summary: { count: state.reviews.length, averageScore: state.reviews.length ? 9 : null },
      });
    }
    if (path === '/search/all') {
      return json({ page: 1, totalPages: 1, totalResults: 1, items: [{
        id: 551, mediaType: 'MOVIE', title: 'Another Film', posterUrl: null, rating: 7.5, date: '2024-01-01',
      }] });
    }
    if (path === '/personal') {
      const tmdbId = Number(url.searchParams.get('tmdbId'));
      const personal = tmdbId === 551
        ? { inWatchlist: false, favorite: true, rating: 7, watched: true, logCount: 2 }
        : state.personal;
      return json({
        target: {
          mediaType: url.searchParams.get('mediaType'), tmdbId,
          seasonNumber: url.searchParams.get('seasonNumber') ? Number(url.searchParams.get('seasonNumber')) : null,
          episodeNumber: url.searchParams.get('episodeNumber') ? Number(url.searchParams.get('episodeNumber')) : null,
        },
        snapshot: tmdbId === 551 ? { ...snapshot, title: 'Another Film' } : snapshot,
        personal,
      });
    }
    if (path === '/logs' && method === 'POST') {
      state.logRequests.push(body);
      if (options.failLogs) return json({ message: 'Log failed' }, 400);
      const episode = body.mediaType === 'EPISODE';
      const personal = episode ? state.episodePersonal : state.personal;
      personal.watched = true;
      personal.inWatchlist = false;
      personal.logCount += body.watchedOn || String(body.reviewBody ?? '').trim() ? 1 : 0;
      if (body.rating != null) personal.rating = body.rating;
      else if (body.clearRating) personal.rating = null;
      if (body.favorite != null) {
        personal.favorite = body.favorite;
        state.favoriteCount = body.favorite ? 1 : 0;
      }
      state.watchlistCount = 0;
      const createsDiary = !!body.watchedOn || String(body.reviewBody ?? '').trim().length > 0;
      const entryType = String(body.reviewBody ?? '').trim() ? 'REVIEW' : 'WATCH';
      let diaryEntry = null;
      if (createsDiary) {
        diaryEntry = {
          id: state.reviews.length + 1, itemType: body.mediaType, mediaType: episode ? 'TV' : 'MOVIE',
          tmdbId: body.tmdbId, authorId: 1, authorDisplayName: 'Test User', body: String(body.reviewBody ?? '').trim(),
          score: body.rating ?? null, watchedOn: body.watchedOn || '2026-12-19', rewatch: !!body.rewatch,
          createdAt: '2026-12-19T00:00:00Z', updatedAt: '2026-12-19T00:00:00Z', mine: true,
          detailId: body.tmdbId, seasonNumber: body.seasonNumber ?? null, episodeNumber: body.episodeNumber ?? null,
          entryType,
        };
        if (entryType === 'REVIEW' && !episode) state.reviews.push(diaryEntry);
      }
      return json({
        target: {
          mediaType: body.mediaType, tmdbId: body.tmdbId,
          seasonNumber: body.seasonNumber ?? null, episodeNumber: body.episodeNumber ?? null,
        },
        snapshot: episode ? { ...snapshot, title: 'Breaking Bad — Episode Two', subtitle: 'S1E2' } : snapshot,
        personal, diaryEntry, diaryEntryType: createsDiary ? entryType : null, removedFromWatchlist: true,
      });
    }
    if (path === '/watched' && method === 'PUT') {
      state.personal.watched = true;
      state.personal.inWatchlist = false;
      state.watchlistCount = 0;
      return json({ target: movieTarget, snapshot, personal: state.personal }, 201);
    }
    if (path === '/watched/MOVIE/550' && method === 'DELETE') {
      state.personal.watched = false;
      return route.fulfill({ status: 204, body: '' });
    }
    if (path === '/ratings' && method === 'PUT') {
      state.ratingRequests++;
      state.personal.rating = body.score;
      state.personal.watched = true;
      state.personal.inWatchlist = false;
      state.watchlistCount = 0;
      return json({
        id: 9, itemType: 'MOVIE', mediaType: 'MOVIE', tmdbId: 550, title: 'Fight Club', subtitle: null,
        posterUrl: null, releaseDate: '1999-10-15', rating: 8.4, score: body.score,
        ratedAt: '2026-12-19T00:00:00Z', detailId: 550, seasonNumber: null, episodeNumber: null,
      }, 201);
    }
    if (path === '/tv/1396/seasons' && method === 'GET') {
      return json([{ id: 77, seasonNumber: 1, name: 'Season 1', overview: '', posterUrl: null, airDate: '2008-01-01', episodeCount: 1 }]);
    }
    if (path === '/tv/1396/seasons/1' && method === 'GET') {
      return json({
        id: 77, seasonNumber: 1, name: 'Season 1', overview: '', posterUrl: null, airDate: '2008-01-01', episodeCount: 1,
        episodes: [{
          id: 99, seasonNumber: 1, episodeNumber: 2, name: 'Episode Two', overview: '', stillUrl: null,
          airDate: '2008-01-21', runtimeMinutes: 45, rating: 9, voteCount: 100,
          personal: authorised ? state.episodePersonal : null,
        }],
      });
    }
    return json({ message: `Unmocked ${method} ${path}` }, 404);
  });

  return state;
}

async function signIn(page: Page): Promise<void> {
  await page.goto('/login');
  await page.getByLabel('Email').fill('test@example.com');
  await page.getByLabel('Password').fill('password123');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
}

async function openMovieLog(page: Page): Promise<void> {
  await page.goto('/movies/details/550');
  await page.locator('.actions').getByRole('button', { name: 'Review or log...' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
}

test('member logs a film atomically and sees review and personal state update', async ({ page }) => {
  const state = await mockApi(page);
  await signIn(page);
  await openMovieLog(page);
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Review (optional)').fill('Great film');
  await dialog.getByRole('button', { name: 'Rate 4.5 stars' }).click();
  await dialog.locator('button.btn-secondary').filter({ hasText: 'Like' }).click();
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();

  await expect(dialog).toHaveCount(0);
  expect(state.logRequests).toHaveLength(1);
  expect(state.logRequests[0]).toMatchObject({ rating: 9, favorite: true, reviewBody: 'Great film' });
  await expect(page.locator('.actions app-watched-button button')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('app-review-section').getByText('Great film')).toBeVisible();
  await expect(page.locator('.nav-count')).toHaveCount(0);
});

test('watch-only rewatch stays out of public reviews and unmark preserves history', async ({ page }) => {
  const state = await mockApi(page);
  await signIn(page);
  await openMovieLog(page);
  let dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  expect(state.logRequests).toHaveLength(1);
  expect(state.reviews).toHaveLength(0);
  await expect(page.locator('app-review-section').getByText('No reviews yet.')).toBeVisible();

  await page.locator('.actions app-watched-button button').click();
  await expect(page.locator('.actions app-watched-button button')).toHaveAttribute('aria-pressed', 'false');
  await page.locator('.actions').getByRole('button', { name: 'Review or log...' }).click();
  dialog = page.getByRole('dialog');
  await expect(dialog.getByText('1 previous diary entry')).toBeVisible();
  await expect(dialog.getByLabel("I've watched this before")).toBeChecked();
});

test('modal title search hydrates current state and episode logs keep full identity', async ({ page }) => {
  const state = await mockApi(page);
  await signIn(page);
  await openMovieLog(page);
  let dialog = page.getByRole('dialog');
  await dialog.getByRole('combobox').fill('Another');
  await dialog.getByRole('option').filter({ hasText: 'Another Film' }).click();
  await expect(dialog.getByText('Another Film', { exact: true })).toBeVisible();
  await expect(dialog.getByText('2 previous diary entries')).toBeVisible();
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();

  await page.goto('/tv/details/1396');
  await page.locator('.episode-actions').getByRole('button', { name: 'Review or log...' }).click();
  dialog = page.getByRole('dialog');
  await expect(dialog.getByText('S1E2', { exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  expect(state.logRequests.at(-1)).toMatchObject({
    mediaType: 'EPISODE', tmdbId: 1396, seasonNumber: 1, episodeNumber: 2,
  });
  await expect(page.locator('.episode-actions app-watched-button button')).toHaveAttribute('aria-pressed', 'true');
});

test('direct rating implies watched and mobile errors keep one draft and one request', async ({ page }) => {
  const state = await mockApi(page, { failLogs: true });
  await signIn(page);
  await page.goto('/movies/details/550');
  await page.locator('.rate-row').getByRole('button', { name: 'Rate 4 stars' }).click();
  await expect(page.locator('.actions app-watched-button button')).toHaveAttribute('aria-pressed', 'true');
  expect(state.ratingRequests).toBe(1);
  expect(state.logRequests).toHaveLength(0);

  await page.setViewportSize({ width: 375, height: 812 });
  await page.locator('.actions').getByRole('button', { name: 'Review or log...' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Save', exact: true }).evaluate(button => {
    (button as HTMLButtonElement).click();
    (button as HTMLButtonElement).click();
  });
  await expect(dialog.getByText('Log failed')).toBeVisible();
  expect(state.logRequests).toHaveLength(1);
  expect(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
});
