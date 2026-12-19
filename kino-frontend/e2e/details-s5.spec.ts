import { expect, test } from '@playwright/test';
import { mockS5Api, signIn, summaryReads } from './s5-mocks';

const movieSummaryPath = '/ratings/MOVIE/550/summary';

test('guest gets public S5 details, histogram and keyboard metadata tabs without private calls or editable controls', async ({ page }) => {
  const state = await mockS5Api(page);
  const unauthorized: number[] = [];
  const summaryAuthorization: Array<string | undefined> = [];
  page.on('response', response => {
    if (response.url().includes('/api/') && response.status() === 401) unauthorized.push(response.status());
  });
  page.on('request', request => {
    if (new URL(request.url()).pathname === `/api${movieSummaryPath}`) {
      summaryAuthorization.push(request.headers()['authorization']);
    }
  });

  await page.goto('/movies/details/550');

  await expect(page.locator('#details-title')).toHaveText(/Fight Club\s+1999/);
  await expect(page.locator('.detail-grid')).toBeVisible();
  await expect(page.locator('.left-column')).toBeVisible();
  await expect(page.locator('.center-header')).toBeVisible();
  await expect(page.locator('.center-column')).toBeVisible();
  await expect(page.locator('.action-column')).toBeVisible();
  await expect(page.locator('.histogram-column')).toBeVisible();
  await expect(page.locator('.old-actions, .actions, .rate-row, .guest-actions')).toHaveCount(0);

  const histogram = page.locator('app-ratings-histogram');
  await expect(histogram.locator('.average-number')).toHaveText('3.5');
  await expect(histogram.locator('.total-ratings')).toHaveText('2 ratings');
  await expect(histogram.locator('.secondary-stats')).toContainText('3 watches');
  await expect(histogram.locator('.secondary-stats')).toContainText('1 like');
  await expect(histogram.locator('.rating-bucket')).toHaveCount(10);
  await expect(histogram.locator('.rating-bucket[data-score="8"]')).toHaveAttribute('data-count', '1');
  await expect(histogram.getByRole('img', { name: '4 stars: 1 rating' })).toBeVisible();
  await expect(page.locator('.community-stats .stat').nth(0)).toContainText('3');
  await expect(page.locator('.community-stats .stat').nth(1)).toContainText('1');

  const actionPanel = page.locator('app-detail-action-panel');
  await expect(actionPanel.locator('.guest-panel')).toBeVisible();
  await expect(actionPanel.getByRole('heading', { name: 'Sign in to log, rate or review' })).toBeVisible();
  await expect(actionPanel.getByRole('link', { name: 'Sign In', exact: true })).toHaveAttribute(
    'href', /\/login\?returnUrl=%2Fmovies%2Fdetails%2F550/,
  );
  await expect(actionPanel.locator('app-star-rating, app-watched-button, app-favorite-button, app-watchlist-button')).toHaveCount(0);
  await expect(page.locator('[data-poster-actions]')).toHaveCount(0);

  const reviews = page.locator('app-review-section');
  await expect(reviews.getByText('Public Reviewer', { exact: false })).toBeVisible();
  await expect(reviews.locator('.review-stars')).toContainText('4.5 / 5');
  await expect(reviews.locator('.review-stars')).toHaveAttribute('aria-label', '4.5 / 5 stars');
  await expect(reviews.getByRole('button', { name: 'Review or log...' })).toHaveCount(0);
  await expect(reviews.getByRole('link', { name: 'Sign In', exact: true })).toHaveCount(0);
  await expect(reviews.getByText('Sign in to write a review.')).toHaveCount(0);

  const castTab = page.getByRole('tab', { name: 'CAST', exact: true });
  const crewTab = page.getByRole('tab', { name: 'CREW', exact: true });
  const detailsTab = page.getByRole('tab', { name: 'DETAILS', exact: true });
  const genresTab = page.getByRole('tab', { name: 'GENRES', exact: true });
  await expect(castTab).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('.cast-panel .cast-item')).toHaveCount(12);
  await expect(page.locator('.cast-panel')).toContainText('Edward Norton');
  await page.getByRole('button', { name: 'Show all', exact: true }).click();
  await expect(page.locator('.cast-panel .cast-item')).toHaveCount(13);
  await expect(page.locator('.cast-panel')).toContainText('Cast Member 13');
  await page.getByRole('button', { name: 'Show less', exact: true }).click();
  await expect(page.locator('.cast-panel .cast-item')).toHaveCount(12);

  await castTab.focus();
  await castTab.press('ArrowRight');
  await expect(crewTab).toHaveAttribute('aria-selected', 'true');
  await expect(crewTab).toBeFocused();
  await expect(page.locator('.crew-panel')).toBeVisible();
  await expect(page.locator('.crew-panel')).toContainText('Director');
  await expect(page.locator('.crew-panel')).toContainText('David Fincher');
  await expect(page.locator('.crew-panel')).toContainText('Director · Directing');
  await expect(page.locator('.crew-panel')).toContainText('Jim Uhls');
  await expect(page.locator('.crew-panel')).toContainText('Screenplay · Writing');

  await crewTab.press('ArrowRight');
  await expect(detailsTab).toHaveAttribute('aria-selected', 'true');
  await expect(detailsTab).toBeFocused();
  const detailsPanel = page.locator('.details-panel');
  await expect(detailsPanel).toBeVisible();
  await expect(detailsPanel).toContainText('2h 19m');
  await expect(detailsPanel).toContainText('English, German');
  await expect(detailsPanel).toContainText('United States, Germany');
  await expect(detailsPanel.locator('.imdb-link')).toHaveAttribute('href', 'https://www.imdb.com/title/tt0137523');
  await expect(detailsPanel.locator('.tmdb-link')).toHaveAttribute('href', 'https://www.themoviedb.org/movie/550');

  await detailsTab.press('End');
  await expect(genresTab).toHaveAttribute('aria-selected', 'true');
  await expect(genresTab).toBeFocused();
  await expect(page.locator('.genres-panel')).toContainText('Drama');
  await expect(page.locator('.genres-panel')).toContainText('based on novel');
  await genresTab.press('Home');
  await expect(castTab).toHaveAttribute('aria-selected', 'true');
  await castTab.press('ArrowLeft');
  await expect(genresTab).toHaveAttribute('aria-selected', 'true');
  await expect(genresTab).toBeFocused();

  expect(state.batchRequests).toHaveLength(0);
  expect(summaryReads(state, movieSummaryPath)).toBe(1);
  expect(summaryAuthorization).toEqual([undefined]);
  expect(unauthorized).toEqual([]);

  await page.setViewportSize({ width: 375, height: 812 });
  await expect(page.locator('.detail-grid')).toBeVisible();
  const mobile = await page.evaluate(() => ({
    viewport: window.innerWidth,
    pageWidth: document.documentElement.scrollWidth,
    columns: getComputedStyle(document.querySelector('.detail-grid')!).gridTemplateColumns,
  }));
  expect(mobile.pageWidth).toBeLessThanOrEqual(mobile.viewport + 1);
  expect(mobile.columns.split(' ').filter(Boolean)).toHaveLength(1);
  for (const selector of ['.left-column', '.center-header', '.action-column', '.center-column', '.histogram-column']) {
    const box = await page.locator(selector).boundingBox();
    expect(box, selector).not.toBeNull();
    expect(box!.x, selector).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width, selector).toBeLessThanOrEqual(376);
  }
  await expect(page.getByRole('tablist', { name: 'Media metadata' })).toBeVisible();
  await expect(histogram).toBeVisible();
  expect(unauthorized).toEqual([]);
});

test('member action panel hydrates once and rating/clear refresh exact histogram and watchlist count', async ({ page }) => {
  const state = await mockS5Api(page, {
    initialPersonal: { inWatchlist: true, favorite: false, rating: null, watched: false, logCount: 2 },
    recommendations: [],
  });
  await signIn(page);
  await page.goto('/movies/details/550');

  const panel = page.locator('app-detail-action-panel');
  const rateFour = panel.getByRole('button', { name: 'Rate 4 stars', exact: true });
  await expect(rateFour).toBeEnabled();
  await expect(panel.locator('.icon-trio app-watched-button button')).toBeEnabled();
  await expect(panel.locator('.icon-trio app-favorite-button button')).toBeEnabled();
  await expect(panel.locator('.icon-trio app-watchlist-button button')).toBeEnabled();
  await expect(panel.locator('app-watchlist-button button')).toHaveAttribute('aria-pressed', 'true');
  await expect(panel.locator('app-watched-button button')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('.watchlist-link .nav-count')).toHaveText('1');
  expect(state.batchRequests).toHaveLength(1);
  expect(state.batchRequests[0].targets).toEqual([{
    mediaType: 'MOVIE', tmdbId: 550, seasonNumber: null, episodeNumber: null,
  }]);

  const histogram = page.locator('app-ratings-histogram');
  await expect(histogram.locator('.average-number')).toHaveText('3.5');
  await expect(histogram.locator('.total-ratings')).toHaveText('2 ratings');
  await rateFour.click();

  await expect(panel.locator('app-watched-button button')).toHaveAttribute('aria-pressed', 'true');
  await expect(panel.locator('app-watchlist-button button')).toHaveAttribute('aria-pressed', 'false');
  await expect(panel.getByRole('button', { name: 'Clear your rating' })).toBeEnabled();
  await expect(histogram.locator('.average-number')).toHaveText('3.7');
  await expect(histogram.locator('.total-ratings')).toHaveText('3 ratings');
  await expect(histogram.locator('.rating-bucket[data-score="8"]')).toHaveAttribute('data-count', '2');
  await expect(histogram.locator('.secondary-stats')).toContainText('3 watches');
  await expect(page.locator('.watchlist-link .nav-count')).toHaveCount(0);
  expect(state.ratingRequests[0]).toMatchObject({
    mediaType: 'MOVIE', tmdbId: 550, seasonNumber: null, episodeNumber: null, score: 8,
  });
  expect(state.watchlistCount).toBe(0);
  expect(state.watchlistCountRequests).toBeGreaterThan(0);
  await expect.poll(() => summaryReads(state, movieSummaryPath)).toBeGreaterThanOrEqual(2);

  const countReadsBeforeClear = state.watchlistCountRequests;
  await panel.getByRole('button', { name: 'Clear your rating' }).click();
  await expect(panel.getByRole('button', { name: 'Clear your rating' })).toBeDisabled();
  await expect(rateFour).toHaveAttribute('aria-pressed', 'false');
  await expect(panel.locator('app-watched-button button')).toHaveAttribute('aria-pressed', 'true');
  await expect(histogram.locator('.average-number')).toHaveText('3.5');
  await expect(histogram.locator('.total-ratings')).toHaveText('2 ratings');
  await expect(histogram.locator('.rating-bucket[data-score="8"]')).toHaveAttribute('data-count', '1');
  await expect.poll(() => summaryReads(state, movieSummaryPath)).toBeGreaterThanOrEqual(3);
  expect(state.ratingRequests).toHaveLength(2);
  expect(state.ratingRequests[1]).toMatchObject({ method: 'DELETE', target: { mediaType: 'MOVIE', tmdbId: 550 } });
  expect(state.watchlistCountRequests).toBe(countReadsBeforeClear);
  expect(state.logRequests).toHaveLength(0);
});
