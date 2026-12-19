import { expect, test } from '@playwright/test';
import {
  mockS5Api,
  movieCard,
  posterCard,
  signIn,
  summaryReads,
  targetKey,
} from './s5-mocks';

const movieSummaryPath = '/ratings/MOVIE/550/summary';
const moreActions = (page: import('@playwright/test').Page) =>
  page.locator('app-media-poster-card .quick-pill button[aria-label^="More actions for"]');

test('Browse and Search hydrate passively rendered posters in deduplicated surface batches', async ({ page }) => {
  let releaseBatch!: () => void;
  const batchGate = new Promise<void>(resolve => { releaseBatch = resolve; });
  const state = await mockS5Api(page, {
    initialPersonal: { inWatchlist: true, watched: true, rating: 6, logCount: 1 },
    batchGate,
  });
  await signIn(page);
  await page.goto('/films');

  await expect.poll(() => state.batchRequests.length).toBe(1);
  await expect(page.locator('[data-testid="catalog-grid"] app-media-card')).toHaveCount(3);
  await expect(page.locator('[data-testid="weekly-hero"] app-media-card')).toHaveCount(2);
  const buttons = moreActions(page);
  await expect(buttons).toHaveCount(5);
  try {
    await expect.poll(() => buttons.evaluateAll(elements =>
      elements.every(element => (element as HTMLButtonElement).disabled))).toBe(true);
    await expect(page.getByText('Loading actions…', { exact: true }).first()).toBeVisible();
  } finally {
    releaseBatch();
  }

  await expect.poll(() => buttons.evaluateAll(elements =>
    elements.every(element => !(element as HTMLButtonElement).disabled))).toBe(true);
  expect(state.batchRequests).toHaveLength(1);
  expect(state.batchRequests[0].targets).toEqual([
    { mediaType: 'MOVIE', tmdbId: 550, seasonNumber: null, episodeNumber: null },
    { mediaType: 'MOVIE', tmdbId: 551, seasonNumber: null, episodeNumber: null },
    { mediaType: 'MOVIE', tmdbId: 552, seasonNumber: null, episodeNumber: null },
  ]);
  const fightPoster = posterCard(page, 'Fight Club (1999)');
  await expect(fightPoster.locator('.quick-pill .quick-action').nth(0)).toHaveAttribute('aria-pressed', 'true');
  await expect(fightPoster.locator('.quick-pill .quick-action').nth(0)).toHaveAttribute('aria-label', 'Remove watched marker');

  await page.goto('/search?q=fight');
  await expect(page.locator('app-search app-media-card')).toHaveCount(3);
  await expect.poll(() => state.batchRequests.length).toBe(2);
  const searchButtons = moreActions(page);
  await expect(searchButtons).toHaveCount(2);
  await expect.poll(() => searchButtons.evaluateAll(elements =>
    elements.every(element => !(element as HTMLButtonElement).disabled))).toBe(true);
  expect(state.batchRequests[1].targets).toEqual([
    { mediaType: 'MOVIE', tmdbId: 550, seasonNumber: null, episodeNumber: null },
    { mediaType: 'MOVIE', tmdbId: 551, seasonNumber: null, episodeNumber: null },
  ]);
  const personPoster = posterCard(page, 'Christian Bale');
  await expect(personPoster).toHaveCount(1);
  await expect(personPoster.locator('[data-poster-actions]')).toHaveCount(0);
  expect(state.batchRequests).toHaveLength(2);
});

test('surface hydration chunks 51 unique poster targets into protected batches of 50 and 1', async ({ page }) => {
  const searchItems = Array.from({ length: 51 }, (_, index) =>
    movieCard(1000 + index, `Batch Film ${index + 1}`));
  const state = await mockS5Api(page, { searchItems, recommendations: [] });
  await signIn(page);
  await page.goto('/search?q=batch');

  await expect(page.locator('app-search app-media-card')).toHaveCount(51);
  await expect.poll(() => state.batchRequests.length).toBe(2);
  const buttons = moreActions(page);
  await expect(buttons).toHaveCount(51);
  await expect.poll(() => buttons.evaluateAll(elements =>
    elements.every(element => !(element as HTMLButtonElement).disabled))).toBe(true);

  expect(state.batchRequests.map(batch => batch.targets.length).sort((a, b) => a - b)).toEqual([1, 50]);
  const targets = state.batchRequests.flatMap(batch => batch.targets);
  expect(targets).toHaveLength(51);
  expect(new Set(targets.map(targetKey)).size).toBe(51);
  expect(targets).toContainEqual({
    mediaType: 'MOVIE', tmdbId: 1000, seasonNumber: null, episodeNumber: null,
  });
  expect(targets).toContainEqual({
    mediaType: 'MOVIE', tmdbId: 1050, seasonNumber: null, episodeNumber: null,
  });
  expect(state.batchRequests.every(batch => batch.targets.length <= 50)).toBe(true);
  expect(state.batchRequests).toHaveLength(2);
});

test('details and carousel share hydrated poster state; eye and Like writes obey summary contracts', async ({ page }) => {
  const state = await mockS5Api(page, {
    initialPersonal: { inWatchlist: true, favorite: false, rating: 6, watched: true, logCount: 2 },
  });
  await signIn(page);
  await page.goto('/movies/details/550');

  const fightPoster = posterCard(page, 'Fight Club (1999)');
  const anotherPoster = posterCard(page, 'Another Film (2024)');
  await expect(fightPoster).toHaveCount(1);
  await expect(anotherPoster).toHaveCount(1);
  const fightMore = fightPoster.getByRole('button', { name: 'More actions for Fight Club (1999)' });
  const anotherMore = anotherPoster.getByRole('button', { name: 'More actions for Another Film (2024)' });
  await expect(fightMore).toBeEnabled();
  await expect(anotherMore).toBeEnabled();

  const hydratedTargets = state.batchRequests.flatMap(batch => batch.targets);
  expect(hydratedTargets).toHaveLength(2);
  expect(new Set(hydratedTargets.map(targetKey)).size).toBe(2);
  expect(hydratedTargets.filter(target => targetKey(target) === 'MOVIE:550')).toHaveLength(1);
  expect(hydratedTargets.filter(target => targetKey(target) === 'MOVIE:551')).toHaveLength(1);
  expect(state.batchRequests.length).toBeLessThanOrEqual(2);

  const panel = page.locator('app-detail-action-panel');
  await expect(panel.getByRole('button', { name: 'Rate 3 stars', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(panel.locator('app-watchlist-button button')).toHaveAttribute('aria-pressed', 'true');
  const watchedQuick = fightPoster.locator('.quick-pill .quick-action').nth(0);
  const likeQuick = fightPoster.locator('.quick-pill .quick-action').nth(1);
  await expect(watchedQuick).toHaveAttribute('aria-label', 'Remove watched marker');
  await expect(watchedQuick).toHaveAttribute('aria-pressed', 'true');
  await expect(likeQuick).toHaveAttribute('aria-label', 'Like');
  await expect(likeQuick).toHaveAttribute('aria-pressed', 'false');

  const histogram = page.locator('app-ratings-histogram');
  await expect(histogram.locator('.average-number')).toHaveText('3.5');
  const readsBeforeEye = summaryReads(state, movieSummaryPath);
  await watchedQuick.click();
  await expect(watchedQuick).toHaveAttribute('aria-label', 'Mark watched');
  await expect(watchedQuick).toHaveAttribute('aria-pressed', 'false');
  await expect(watchedQuick).toBeEnabled();
  await expect(panel.locator('app-watched-button button')).toHaveAttribute('aria-pressed', 'false');
  expect(state.watchedRequests.at(-1)).toMatchObject({ method: 'DELETE', target: { mediaType: 'MOVIE', tmdbId: 550 } });
  expect(summaryReads(state, movieSummaryPath)).toBe(readsBeforeEye);

  const countReadsBeforeEyePut = state.watchlistCountRequests;
  await watchedQuick.click();
  await expect(watchedQuick).toHaveAttribute('aria-label', 'Remove watched marker');
  await expect(watchedQuick).toHaveAttribute('aria-pressed', 'true');
  await expect(watchedQuick).toBeEnabled();
  await expect(panel.locator('app-watchlist-button button')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('.watchlist-link .nav-count')).toHaveCount(0);
  await expect.poll(() => state.watchlistCountRequests).toBeGreaterThan(countReadsBeforeEyePut);
  expect(state.watchedRequests.at(-1)).toMatchObject({
    mediaType: 'MOVIE', tmdbId: 550, seasonNumber: null, episodeNumber: null, removeFromWatchlist: true,
  });
  expect(summaryReads(state, movieSummaryPath)).toBe(readsBeforeEye);

  const readsBeforeLike = summaryReads(state, movieSummaryPath);
  const favoriteCountReadsBeforeLike = state.favoriteCountRequests;
  await likeQuick.click();
  await expect(likeQuick).toHaveAttribute('aria-label', 'Remove Like');
  await expect(likeQuick).toHaveAttribute('aria-pressed', 'true');
  await expect(likeQuick).toBeEnabled();
  await expect(panel.locator('app-favorite-button button')).toHaveAttribute('aria-pressed', 'true');
  await expect(histogram.locator('.secondary-stats')).toContainText('2 likes');
  await expect.poll(() => summaryReads(state, movieSummaryPath)).toBe(readsBeforeLike + 1);
  await expect.poll(() => state.favoriteCountRequests).toBeGreaterThan(favoriteCountReadsBeforeLike);
  expect(state.favoriteRequests[0]).toMatchObject({
    mediaType: 'MOVIE', tmdbId: 550, seasonNumber: null, episodeNumber: null,
  });
  expect(state.favoriteCount).toBe(1);
});

test('keyboard poster popover hands hydrated state to one atomic log and refreshes only the exact summary', async ({ page }) => {
  const state = await mockS5Api(page, {
    initialPersonal: { inWatchlist: true, favorite: true, rating: 6, watched: true, logCount: 2 },
    recommendations: [movieCard(550, 'Fight Club')],
  });
  await signIn(page);
  await page.goto('/movies/details/550');

  const poster = posterCard(page, 'Fight Club (1999)');
  const trigger = poster.getByRole('button', { name: 'More actions for Fight Club (1999)' });
  const popover = poster.locator('.poster-popover');
  await expect(trigger).toBeEnabled();
  await expect(page.locator('app-ratings-histogram .average-number')).toHaveText('3.5');
  await trigger.focus();
  await trigger.press('Enter');
  await expect(trigger).toHaveAttribute('aria-expanded', 'true');
  await expect(popover).toBeVisible();
  await expect(popover.getByRole('button', { name: 'Rate 3 stars', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(popover.getByRole('button', { name: 'Clear your rating' })).toBeEnabled();
  await page.keyboard.press('Escape');
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  await expect(popover).not.toBeVisible();
  await expect(trigger).toBeFocused();

  await trigger.press('Enter');
  await expect(popover).toBeVisible();
  const logButton = popover.getByRole('button', { name: 'Review or log...' });
  await logButton.focus();
  await logButton.press('Enter');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(popover).not.toBeVisible();
  await expect(dialog.getByRole('heading', { name: 'Fight Club', exact: true })).toBeVisible();
  await expect(dialog.getByText('2 previous diary entries', { exact: true })).toBeVisible();
  await expect(dialog.locator('app-rating-input').getByRole('button', { name: 'Rate 3 stars', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(dialog.locator('button.btn-secondary').filter({ hasText: 'Liked' })).toHaveAttribute('aria-pressed', 'true');

  await dialog.getByLabel('Review (optional)').fill('Logged from poster');
  const readsBeforeLog = summaryReads(state, movieSummaryPath);
  const watchlistReadsBeforeLog = state.watchlistCountRequests;
  const favoriteReadsBeforeLog = state.favoriteCountRequests;
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  expect(state.logRequests).toHaveLength(1);
  expect(state.logRequests[0]).toMatchObject({
    mediaType: 'MOVIE',
    tmdbId: 550,
    seasonNumber: null,
    episodeNumber: null,
    rating: 6,
    favorite: null,
    reviewBody: 'Logged from poster',
  });
  const ownReview = page.locator('app-review-section .review.mine').filter({ hasText: 'Logged from poster' });
  await expect(ownReview).toBeVisible();
  await expect(ownReview.locator('.review-stars')).toContainText('3 / 5');
  await expect(page.locator('app-ratings-histogram .secondary-stats')).toContainText('4 watches');
  await expect.poll(() => summaryReads(state, movieSummaryPath)).toBe(readsBeforeLog + 1);
  await expect.poll(() => state.watchlistCountRequests).toBeGreaterThan(watchlistReadsBeforeLog);
  await expect.poll(() => state.favoriteCountRequests).toBeGreaterThan(favoriteReadsBeforeLog);
  await expect(page.locator('.watchlist-link .nav-count')).toHaveCount(0);
});

test('failed poster Like removal rolls back optimistic state and pending-write log/edit/delete gates', async ({ page }) => {
  let releaseFavorite!: () => void;
  const favoriteWriteGate = new Promise<void>(resolve => { releaseFavorite = resolve; });
  const state = await mockS5Api(page, {
    initialPersonal: { favorite: true },
    recommendations: [movieCard(550, 'Fight Club')],
    failFavoriteWrites: true,
    favoriteWriteGate,
  });
  state.reviews.push({
    id: 902,
    itemType: 'MOVIE',
    mediaType: 'MOVIE',
    tmdbId: 550,
    authorId: 1,
    authorDisplayName: 'Test User',
    body: 'Existing own review',
    score: 8,
    ratingStars: 4,
    watchedOn: '2026-12-18',
    rewatch: false,
    createdAt: '2026-12-18T20:00:00Z',
    updatedAt: '2026-12-18T20:00:00Z',
    mine: true,
    detailId: 550,
    seasonNumber: null,
    episodeNumber: null,
    entryType: 'REVIEW',
    title: 'Fight Club',
    subtitle: null,
    posterUrl: null,
    releaseDate: '1999-10-15',
    releaseYear: 1999,
    liked: true,
  });
  await signIn(page);
  await page.goto('/movies/details/550');

  const poster = posterCard(page, 'Fight Club (1999)');
  const like = poster.locator('.quick-pill .quick-action').nth(1);
  const more = poster.getByRole('button', { name: 'More actions for Fight Club (1999)' });
  const panel = page.locator('app-detail-action-panel');
  const panelLike = panel.locator('app-favorite-button button');
  const panelLog = panel.getByRole('button', { name: 'Review or log...' });
  const reviews = page.locator('app-review-section');
  const reviewLog = reviews.getByRole('button', { name: 'Review or log...' });
  const ownReview = reviews.locator('.review.mine').filter({ hasText: 'Existing own review' });
  const edit = ownReview.getByRole('button', { name: 'Edit', exact: true });
  const remove = ownReview.getByRole('button', { name: 'Delete', exact: true });
  await expect(like).toBeEnabled();
  await expect(like).toHaveAttribute('aria-label', 'Remove Like');
  await expect(like).toHaveAttribute('aria-pressed', 'true');
  await expect(panelLike).toHaveAttribute('aria-pressed', 'true');
  await expect(ownReview).toBeVisible();
  await expect(page.locator('app-ratings-histogram .average-number')).toHaveText('3.5');
  const readsBefore = summaryReads(state, movieSummaryPath);
  const countReadsBefore = state.favoriteCountRequests;

  await like.click();
  try {
    await expect(like).toHaveAttribute('aria-label', 'Like');
    await expect(like).toHaveAttribute('aria-pressed', 'false');
    await expect(like).toBeDisabled();
    await expect(panelLike).toHaveAttribute('aria-pressed', 'false');
    await expect.poll(() => state.favoriteRequests.length).toBe(1);
    expect(state.favoriteRequests[0]).toMatchObject({
      method: 'DELETE', target: { mediaType: 'MOVIE', tmdbId: 550 },
    });
    await expect(more).toBeDisabled();
    await expect(panelLog).toBeDisabled();
    await expect(reviewLog).toBeDisabled();
    await expect(edit).toBeDisabled();
    await expect(remove).toBeDisabled();
  } finally {
    releaseFavorite();
  }

  await expect(like).toHaveAttribute('aria-label', 'Remove Like');
  await expect(like).toHaveAttribute('aria-pressed', 'true');
  await expect(like).toBeEnabled();
  await expect(panelLike).toHaveAttribute('aria-pressed', 'true');
  await expect(poster.getByRole('alert')).toContainText('Like failed');
  await expect(more).toBeEnabled();
  await expect(panelLog).toBeEnabled();
  await expect(reviewLog).toBeEnabled();
  await expect(edit).toBeEnabled();
  await expect(remove).toBeEnabled();
  expect(state.favoriteCount).toBe(1);
  expect(state.favoriteCountRequests).toBe(countReadsBefore);
  expect(summaryReads(state, movieSummaryPath)).toBe(readsBefore);
});

test('375px touch layout keeps detail columns and poster actions visible and usable', async ({ browser }, testInfo) => {
  const context = await browser.newContext({
    baseURL: testInfo.project.use.baseURL,
    viewport: { width: 375, height: 812 },
    hasTouch: true,
    isMobile: true,
  });
  const page = await context.newPage();
  try {
    const state = await mockS5Api(page);
    await signIn(page);
    await page.goto('/movies/details/550');

    const poster = posterCard(page, 'Fight Club (1999)');
    const more = poster.getByRole('button', { name: 'More actions for Fight Club (1999)' });
    await expect(more).toBeEnabled();
    const quickPill = poster.locator('.quick-pill');
    await expect(quickPill).toBeVisible();
    expect(await quickPill.evaluate(element => getComputedStyle(element).opacity)).toBe('1');
    await expect(poster.locator('.quick-action')).toHaveCount(3);

    const like = poster.locator('.quick-pill .quick-action').nth(1);
    await like.tap();
    await expect(like).toHaveAttribute('aria-label', 'Remove Like');
    await expect(like).toHaveAttribute('aria-pressed', 'true');
    await expect(like).toBeEnabled();
    expect(state.favoriteRequests).toHaveLength(1);

    await more.tap();
    const popover = poster.locator('.poster-popover');
    await expect(popover).toBeVisible();
    await expect.poll(async () => {
      const box = await popover.boundingBox();
      return !!box && box.x >= 0 && box.y >= 0 && box.x + box.width <= 376 && box.y + box.height <= 813;
    }).toBe(true);
    await popover.getByRole('button', { name: 'Close actions' }).tap();
    await expect(popover).not.toBeVisible();

    const dimensions = await page.evaluate(() => ({
      viewport: window.innerWidth,
      pageWidth: document.documentElement.scrollWidth,
      columns: getComputedStyle(document.querySelector('.detail-grid')!).gridTemplateColumns,
    }));
    expect(dimensions.viewport).toBe(375);
    expect(dimensions.pageWidth).toBeLessThanOrEqual(376);
    expect(dimensions.columns.split(' ').filter(Boolean)).toHaveLength(1);
    for (const selector of ['.left-column', '.center-header', '.action-column', '.center-column', '.histogram-column']) {
      const box = await page.locator(selector).boundingBox();
      expect(box, selector).not.toBeNull();
      expect(box!.x, selector).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width, selector).toBeLessThanOrEqual(376);
    }
    await expect(page.getByRole('tablist', { name: 'Media metadata' })).toBeVisible();
  } finally {
    await context.close();
  }
});
