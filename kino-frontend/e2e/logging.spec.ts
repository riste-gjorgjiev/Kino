import { expect, test, Page } from '@playwright/test';

const movieTarget = { mediaType: 'MOVIE', tmdbId: 550, seasonNumber: null, episodeNumber: null };
const snapshot = {
  title: 'Fight Club', subtitle: null, posterUrl: null, releaseDate: '1999-10-15', rating: 8.4,
};

type Personal = {
  inWatchlist: boolean;
  favorite: boolean;
  rating: number | null;
  watched: boolean;
  logCount: number;
};
type Target = {
  mediaType: string;
  tmdbId: number;
  seasonNumber?: number | null;
  episodeNumber?: number | null;
};
type Summary = {
  averageStars: number | null;
  totalRatings: number;
  totalWatches: number;
  totalLikes: number;
  distribution: Record<string, number>;
};

const emptyPersonal = (): Personal => ({
  inWatchlist: false, favorite: false, rating: null, watched: false, logCount: 0,
});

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
    crew: [], spokenLanguages: ['English'], productionCountries: ['United States'], imdbId: null,
    keywords: [], recommendations: [], personal,
  };
}

function recalcRatings(summary: Summary): void {
  const entries = Object.entries(summary.distribution);
  summary.totalRatings = entries.reduce((total, [, count]) => total + count, 0);
  const scoreTotal = entries.reduce((total, [score, count]) => total + Number(score) * count, 0);
  summary.averageStars = summary.totalRatings ? scoreTotal / summary.totalRatings / 2 : null;
}

async function mockApi(page: Page, options: { failLogs?: boolean } = {}) {
  const state = {
    personal: { ...emptyPersonal(), inWatchlist: true },
    tvPersonal: emptyPersonal(),
    episodePersonal: emptyPersonal(),
    anotherPersonal: { ...emptyPersonal(), favorite: true, rating: 7, watched: true, logCount: 2 },
    watchlistCount: 1,
    favoriteCount: 0,
    movieSummary: {
      averageStars: 3.5, totalRatings: 2, totalWatches: 3, totalLikes: 1,
      distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 1, 7: 0, 8: 1, 9: 0, 10: 0 },
    } as Summary,
    tvSummary: {
      averageStars: 4.5, totalRatings: 1, totalWatches: 2, totalLikes: 0,
      distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0, 8: 0, 9: 1, 10: 0 },
    } as Summary,
    reviews: [] as Array<Record<string, unknown>>,
    logRequests: [] as Array<Record<string, unknown>>,
    batchRequests: [] as Array<{ targets: Target[] }>,
    summaryRequests: [] as string[],
    watchlistCountRequests: 0,
    favoriteCountRequests: 0,
    ratingRequests: 0,
  };

  const normalizeTarget = (value: Record<string, unknown>): Target => ({
    mediaType: String(value['mediaType']),
    tmdbId: Number(value['tmdbId']),
    seasonNumber: value['seasonNumber'] == null ? null : Number(value['seasonNumber']),
    episodeNumber: value['episodeNumber'] == null ? null : Number(value['episodeNumber']),
  });
  const allTargets = (): Target[] => [
    movieTarget,
    { mediaType: 'MOVIE', tmdbId: 551, seasonNumber: null, episodeNumber: null },
    { mediaType: 'TV', tmdbId: 1396, seasonNumber: null, episodeNumber: null },
    { mediaType: 'EPISODE', tmdbId: 1396, seasonNumber: 1, episodeNumber: 2 },
  ];
  const personalFor = (target: Target): Personal => {
    if (target.mediaType === 'EPISODE') return state.episodePersonal;
    if (target.tmdbId === 551) return state.anotherPersonal;
    if (target.mediaType === 'TV') return state.tvPersonal;
    return state.personal;
  };
  const snapshotFor = (target: Target) => {
    if (target.mediaType === 'EPISODE') {
      return { ...snapshot, title: 'Breaking Bad — Episode Two', subtitle: 'S1E2', releaseDate: '2008-01-21' };
    }
    if (target.tmdbId === 551) return { ...snapshot, title: 'Another Film', releaseDate: '2024-01-01' };
    if (target.mediaType === 'TV') return { ...snapshot, title: 'Breaking Bad', releaseDate: '2008-01-20' };
    return snapshot;
  };
  const idsFor = (target: Target) => {
    const personal = personalFor(target);
    const base = target.mediaType === 'EPISODE' ? 300 : target.tmdbId === 551 ? 200 : target.mediaType === 'TV' ? 400 : 100;
    return {
      watchlistItemId: personal.inWatchlist ? base + 1 : null,
      favoriteItemId: personal.favorite ? base + 2 : null,
      ratingId: personal.rating != null ? base + 3 : null,
    };
  };
  const summaryFor = (target: Target): Summary | null => {
    if (target.mediaType === 'MOVIE' && target.tmdbId === 550) return state.movieSummary;
    if (target.mediaType === 'TV' && target.tmdbId === 1396) return state.tvSummary;
    return null;
  };
  const changeRating = (target: Target, before: number | null, after: number | null): void => {
    const summary = summaryFor(target);
    if (!summary || before === after) return;
    if (before != null) summary.distribution[String(before)] = Math.max(0, (summary.distribution[String(before)] ?? 0) - 1);
    if (after != null) summary.distribution[String(after)] = (summary.distribution[String(after)] ?? 0) + 1;
    recalcRatings(summary);
  };
  const changeWatchlist = (before: boolean, after: boolean): void => {
    if (before === after) return;
    state.watchlistCount = Math.max(0, state.watchlistCount + (after ? 1 : -1));
  };
  const changeFavorite = (target: Target, before: boolean, after: boolean): void => {
    if (before === after) return;
    state.favoriteCount = Math.max(0, state.favoriteCount + (after ? 1 : -1));
    const summary = summaryFor(target);
    if (summary) summary.totalLikes = Math.max(0, summary.totalLikes + (after ? 1 : -1));
  };
  const findRow = (kind: 'watchlistItemId' | 'favoriteItemId' | 'ratingId', id: number) =>
    allTargets().find(target => idsFor(target)[kind] === id);
  const entryFor = (target: Target, kind: 'watchlist' | 'favorite' | 'rating', score?: number) => ({
    id: idsFor(target)[kind === 'watchlist' ? 'watchlistItemId' : kind === 'favorite' ? 'favoriteItemId' : 'ratingId'],
    itemType: target.mediaType,
    mediaType: target.mediaType === 'EPISODE' ? 'TV' : target.mediaType,
    tmdbId: target.tmdbId,
    ...snapshotFor(target),
    ...(kind === 'rating' ? { score, ratedAt: '2026-12-19T00:00:00Z' } : { addedAt: '2026-12-19T00:00:00Z' }),
    detailId: target.tmdbId,
    seasonNumber: target.seasonNumber ?? null,
    episodeNumber: target.episodeNumber ?? null,
  });

  await page.route('**/api/**', async route => {
    const request = route.request();
    const method = request.method();
    const url = new URL(request.url());
    const path = url.pathname.replace(/^\/api/, '');
    const authorised = request.headers()['authorization']?.startsWith('Bearer ') ?? false;
    const json = (body: unknown, status = 200) => route.fulfill({
      status, contentType: 'application/json', body: JSON.stringify(body),
    });
    const body = method === 'POST' || method === 'PUT'
      ? JSON.parse(request.postData() ?? '{}') as Record<string, unknown>
      : {};

    if (path === '/auth/login' || path === '/auth/register') return json(authResponse());
    if (path === '/auth/refresh') return json(authResponse());
    if (path === '/auth/logout') {
      if (!authorised) return json({ status: 401, message: 'Authentication required' }, 401);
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
    if (privatePath && !authorised) {
      return json({ status: 401, message: 'Authentication required' }, 401);
    }

    if (publicSummary) {
      state.summaryRequests.push(path);
      const target: Target = {
        mediaType: path.split('/')[2],
        tmdbId: Number(path.split('/')[3]),
      };
      return json(summaryFor(target) ?? {
        averageStars: null, totalRatings: 0, totalWatches: 0, totalLikes: 0,
        distribution: Object.fromEntries(Array.from({ length: 10 }, (_, index) => [String(index + 1), 0])),
      });
    }
    if (path === '/watchlist/count' && method === 'GET') {
      state.watchlistCountRequests++;
      return json({ count: state.watchlistCount });
    }
    if (path === '/favorites/count' && method === 'GET') {
      state.favoriteCountRequests++;
      return json({ count: state.favoriteCount });
    }
    if (path === '/home/activity' && method === 'GET') return json([]);
    if (path === '/movies/trending' || path === '/tv/trending') {
      return json({ page: 1, totalPages: 1, totalResults: 0, items: [] });
    }
    if (path === '/movies/550' && method === 'GET') {
      return json(details('MOVIE', 550, 'Fight Club', authorised ? state.personal : null));
    }
    if (path === '/tv/1396' && method === 'GET') {
      return json(details('TV', 1396, 'Breaking Bad', authorised ? state.tvPersonal : null));
    }
    if (path === '/personal/batch' && method === 'POST') {
      const batch = body as unknown as { targets: Array<Record<string, unknown>> };
      if ((batch.targets ?? []).length > 50) return json({ message: 'At most 50 targets are allowed' }, 400);
      const targets = (batch.targets ?? []).map(normalizeTarget);
      state.batchRequests.push({ targets });
      return json({
        items: targets.map(target => ({
          target,
          personal: personalFor(target),
          ...idsFor(target),
        })),
      });
    }
    if (path === '/personal' && method === 'GET') {
      const target = normalizeTarget(Object.fromEntries(url.searchParams.entries()));
      return json({ target, snapshot: snapshotFor(target), personal: personalFor(target) });
    }
    if (path === '/reviews' && method === 'GET') {
      const mediaType = url.searchParams.get('mediaType');
      const tmdbId = Number(url.searchParams.get('tmdbId'));
      const seasonNumber = url.searchParams.has('seasonNumber') ? Number(url.searchParams.get('seasonNumber')) : null;
      const episodeNumber = url.searchParams.has('episodeNumber') ? Number(url.searchParams.get('episodeNumber')) : null;
      const items = state.reviews.filter(review => review['itemType'] === mediaType
        && review['detailId'] === tmdbId
        && (review['seasonNumber'] ?? null) === seasonNumber
        && (review['episodeNumber'] ?? null) === episodeNumber);
      const scores = items.map(review => review['score']).filter((score): score is number => typeof score === 'number');
      return json({
        page: 1, totalPages: 1, totalResults: items.length, items,
        summary: {
          count: items.length,
          averageScore: scores.length ? scores.reduce((total, score) => total + score, 0) / scores.length : null,
        },
      });
    }
    if (path === '/search/all') {
      return json({ page: 1, totalPages: 1, totalResults: 1, items: [{
        id: 551, mediaType: 'MOVIE', title: 'Another Film', posterUrl: null, rating: 7.5, date: '2024-01-01',
      }] });
    }
    if (path === '/logs' && method === 'POST') {
      state.logRequests.push(body);
      if (options.failLogs) return json({ message: 'Log failed' }, 400);
      const target = normalizeTarget(body);
      const personal = personalFor(target);
      const before = { ...personal };
      const reviewBody = String(body['reviewBody'] ?? '').trim();
      const createsDiary = !!body['watchedOn'] || reviewBody.length > 0;
      personal.watched = true;
      personal.inWatchlist = false;
      if (createsDiary) personal.logCount += 1;
      if (body['rating'] != null) personal.rating = Number(body['rating']);
      else if (body['clearRating']) personal.rating = null;
      if (body['favorite'] != null) personal.favorite = !!body['favorite'];
      changeWatchlist(before.inWatchlist, personal.inWatchlist);
      changeFavorite(target, before.favorite, personal.favorite);
      changeRating(target, before.rating, personal.rating);
      const summary = summaryFor(target);
      if (summary && createsDiary) summary.totalWatches += 1;

      const entryType = reviewBody ? 'REVIEW' : 'WATCH';
      let diaryEntry = null;
      if (createsDiary) {
        const entryScore = personal.rating;
        diaryEntry = {
          id: state.reviews.length + 1,
          itemType: target.mediaType,
          mediaType: target.mediaType === 'EPISODE' ? 'TV' : target.mediaType,
          tmdbId: target.tmdbId,
          authorId: 1,
          authorDisplayName: 'Test User',
          body: reviewBody,
          score: body['rating'] ?? null,
          ratingStars: entryScore == null ? null : entryScore / 2,
          watchedOn: body['watchedOn'] || '2026-12-19',
          rewatch: !!body['rewatch'],
          createdAt: '2026-12-19T00:00:00Z',
          updatedAt: '2026-12-19T00:00:00Z',
          mine: true,
          detailId: target.tmdbId,
          seasonNumber: target.seasonNumber ?? null,
          episodeNumber: target.episodeNumber ?? null,
          entryType,
          title: snapshotFor(target).title,
          subtitle: snapshotFor(target).subtitle,
          posterUrl: snapshotFor(target).posterUrl,
          releaseDate: snapshotFor(target).releaseDate,
          releaseYear: Number(snapshotFor(target).releaseDate?.slice(0, 4)) || null,
          liked: personal.favorite,
        };
        if (entryType === 'REVIEW') state.reviews.push(diaryEntry);
      }
      return json({
        target,
        snapshot: snapshotFor(target),
        personal,
        diaryEntry,
        diaryEntryType: createsDiary ? entryType : null,
        removedFromWatchlist: before.inWatchlist && !personal.inWatchlist,
      });
    }
    if (path === '/watched' && method === 'PUT') {
      const target = normalizeTarget(body);
      const personal = personalFor(target);
      const wasSaved = personal.inWatchlist;
      personal.watched = true;
      personal.inWatchlist = body['removeFromWatchlist'] === false ? personal.inWatchlist : false;
      changeWatchlist(wasSaved, personal.inWatchlist);
      return json({ target, snapshot: snapshotFor(target), personal }, 201);
    }
    const watchedMatch = path.match(/^\/watched\/([^/]+)\/(\d+)$/);
    if (watchedMatch && method === 'DELETE') {
      const target = normalizeTarget({
        mediaType: watchedMatch[1],
        tmdbId: watchedMatch[2],
        seasonNumber: url.searchParams.get('seasonNumber'),
        episodeNumber: url.searchParams.get('episodeNumber'),
      });
      personalFor(target).watched = false;
      return route.fulfill({ status: 204, body: '' });
    }
    if (path === '/ratings' && method === 'PUT') {
      state.ratingRequests++;
      const target = normalizeTarget(body);
      const personal = personalFor(target);
      const before = { ...personal };
      personal.rating = Number(body['score']);
      personal.watched = true;
      personal.inWatchlist = false;
      changeWatchlist(before.inWatchlist, personal.inWatchlist);
      changeRating(target, before.rating, personal.rating);
      return json(entryFor(target, 'rating', personal.rating), 201);
    }
    const ratingMatch = path.match(/^\/ratings\/(\d+)$/);
    if (ratingMatch && method === 'DELETE') {
      const target = findRow('ratingId', Number(ratingMatch[1]));
      if (!target) return json({ message: 'Rating not found' }, 404);
      const personal = personalFor(target);
      const before = personal.rating;
      personal.rating = null;
      changeRating(target, before, null);
      return route.fulfill({ status: 204, body: '' });
    }
    if (path === '/favorites' && method === 'PUT') {
      const target = normalizeTarget(body);
      const personal = personalFor(target);
      const before = personal.favorite;
      personal.favorite = true;
      changeFavorite(target, before, true);
      return json(entryFor(target, 'favorite'), 201);
    }
    const favoriteMatch = path.match(/^\/favorites\/(\d+)$/);
    if (favoriteMatch && method === 'DELETE') {
      const target = findRow('favoriteItemId', Number(favoriteMatch[1]));
      if (!target) return json({ message: 'Favorite not found' }, 404);
      const personal = personalFor(target);
      const before = personal.favorite;
      personal.favorite = false;
      changeFavorite(target, before, false);
      return route.fulfill({ status: 204, body: '' });
    }
    if (path === '/watchlist' && method === 'PUT') {
      const target = normalizeTarget(body);
      const personal = personalFor(target);
      const before = personal.inWatchlist;
      personal.inWatchlist = true;
      changeWatchlist(before, true);
      return json(entryFor(target, 'watchlist'), 201);
    }
    const watchlistMatch = path.match(/^\/watchlist\/(\d+)$/);
    if (watchlistMatch && method === 'DELETE') {
      const target = findRow('watchlistItemId', Number(watchlistMatch[1]));
      if (!target) return json({ message: 'Watchlist row not found' }, 404);
      const personal = personalFor(target);
      const before = personal.inWatchlist;
      personal.inWatchlist = false;
      changeWatchlist(before, false);
      return route.fulfill({ status: 204, body: '' });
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
  await page.locator('app-detail-action-panel').getByRole('button', { name: 'Review or log...' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
}

const movieSummaryReads = (state: { summaryRequests: string[] }): number =>
  state.summaryRequests.filter(path => path === '/ratings/MOVIE/550/summary').length;
const tvSummaryReads = (state: { summaryRequests: string[] }): number =>
  state.summaryRequests.filter(path => path === '/ratings/TV/1396/summary').length;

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
  await expect(page.locator('app-detail-action-panel app-watched-button button')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('app-review-section').getByText('Great film')).toBeVisible();
  await expect(page.locator('app-review-section .review-stars')).toContainText('4.5 / 5');
  await expect(page.locator('.nav-count')).toHaveCount(0);
  await expect.poll(() => movieSummaryReads(state)).toBeGreaterThanOrEqual(2);
  expect(state.watchlistCountRequests).toBeGreaterThan(0);
  expect(state.favoriteCountRequests).toBeGreaterThan(0);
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
  await expect(page.locator('app-review-section').getByText('No reviews yet. Be the first to write one.')).toBeVisible();
  await expect.poll(() => movieSummaryReads(state)).toBeGreaterThanOrEqual(2);

  const readsBeforeEye = movieSummaryReads(state);
  await page.locator('app-detail-action-panel app-watched-button button').click();
  await expect(page.locator('app-detail-action-panel app-watched-button button')).toHaveAttribute('aria-pressed', 'false');
  expect(movieSummaryReads(state)).toBe(readsBeforeEye);
  await page.locator('app-detail-action-panel').getByRole('button', { name: 'Review or log...' }).click();
  dialog = page.getByRole('dialog');
  await expect(dialog.getByText('1 previous diary entry')).toBeVisible();
  await expect(dialog.getByLabel("I've watched this before")).toBeChecked();
});

test('modal title search hydrates current state and episode actions keep identity without parent summary refreshes', async ({ page }) => {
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
  await expect(page.locator('app-ratings-histogram .average-number')).toBeVisible();
  const parentReads = tvSummaryReads(state);
  const parentSummaryBefore = JSON.stringify(state.tvSummary);
  const episodeActions = page.locator('.episode-actions');
  await episodeActions.getByRole('button', { name: 'Review or log...' }).click();
  dialog = page.getByRole('dialog');
  await expect(dialog.getByText('S1E2', { exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  expect(state.logRequests).toHaveLength(1);
  expect(state.logRequests.at(-1)).toMatchObject({
    mediaType: 'EPISODE', tmdbId: 1396, seasonNumber: 1, episodeNumber: 2,
  });
  expect(state.batchRequests.flatMap(batch => batch.targets)).toContainEqual({
    mediaType: 'EPISODE', tmdbId: 1396, seasonNumber: 1, episodeNumber: 2,
  });
  const watched = episodeActions.locator('app-watched-button button');
  await expect(watched).toHaveAttribute('aria-pressed', 'true');
  expect(tvSummaryReads(state)).toBe(parentReads);

  await episodeActions.getByRole('button', { name: 'Rate 4 stars', exact: true }).click();
  await expect(episodeActions.getByRole('button', { name: 'Rate 4 stars', exact: true })).toHaveAttribute('aria-pressed', 'true');
  expect(state.ratingRequests).toBe(1);
  expect(state.episodePersonal.rating).toBe(8);

  await episodeActions.locator('app-favorite-button button').click();
  await expect(episodeActions.locator('app-favorite-button button')).toHaveAttribute('aria-pressed', 'true');
  expect(state.episodePersonal.favorite).toBe(true);

  await watched.click();
  await expect(watched).toHaveAttribute('aria-pressed', 'false');
  await expect(watched).toBeEnabled();
  await watched.click();
  await expect(watched).toHaveAttribute('aria-pressed', 'true');
  await expect(watched).toBeEnabled();
  await page.waitForLoadState('networkidle');
  expect(state.logRequests).toHaveLength(1);
  expect(tvSummaryReads(state)).toBe(parentReads);
  expect(JSON.stringify(state.tvSummary)).toBe(parentSummaryBefore);
});

test('direct rating implies watched and mobile errors keep one draft and one request', async ({ page }) => {
  const state = await mockApi(page, { failLogs: true });
  await signIn(page);
  await page.goto('/movies/details/550');
  const panel = page.locator('app-detail-action-panel');
  await panel.getByRole('button', { name: 'Rate 4 stars' }).click();
  await expect(panel.locator('app-watched-button button')).toHaveAttribute('aria-pressed', 'true');
  await expect(panel.getByRole('button', { name: 'Clear your rating' })).toBeEnabled();
  expect(state.ratingRequests).toBe(1);
  expect(state.logRequests).toHaveLength(0);
  await expect.poll(() => movieSummaryReads(state)).toBeGreaterThanOrEqual(2);
  expect(state.watchlistCount).toBe(0);
  expect(state.watchlistCountRequests).toBeGreaterThan(0);

  await page.setViewportSize({ width: 375, height: 812 });
  await panel.getByRole('button', { name: 'Review or log...' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Save', exact: true }).evaluate(button => {
    (button as HTMLButtonElement).click();
    (button as HTMLButtonElement).click();
  });
  await expect(dialog.getByText('Log failed')).toBeVisible();
  expect(state.logRequests).toHaveLength(1);
  expect(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
});
