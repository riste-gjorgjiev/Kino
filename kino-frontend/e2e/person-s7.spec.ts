import { expect, test, Page } from '@playwright/test';
import { mockS5Api, personCredits, signIn, targetKey } from './s5-mocks';

async function selectFilter(page: Page, label: string, value: string): Promise<void> {
  await page.getByLabel(label, { exact: true }).selectOption(value);
}

test('S7 guest filmography has independent URL filters, canonical sharing and no private calls', async ({ page }) => {
  await mockS5Api(page);
  const privateChecks: string[] = [];
  const personReads: string[] = [];
  page.on('request', request => {
    const path = new URL(request.url()).pathname;
    if (path === '/api/watched/check') privateChecks.push(request.url());
    if (path === '/api/person/3') personReads.push(request.url());
  });
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/person/3');

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Christian Bale');
  await expect(page.locator('[data-testid="person-credit-grid"] app-media-card')).toHaveCount(4);
  await expect(page.locator('.progress-panel')).toContainText('Sign in');
  expect(privateChecks).toHaveLength(0);
  await expect(page.getByRole('link', { name: /View on TMDB/ })).toHaveAttribute('href', 'https://www.themoviedb.org/person/3');
  await expect(page.getByRole('link', { name: /View on TMDB/ })).toHaveAttribute('rel', 'noopener noreferrer');

  await selectFilter(page, 'Role', 'actor');
  await expect(page).toHaveURL(/[?&]role=actor/);
  await expect(page.locator('[data-testid="person-credit-grid"] app-media-card')).toHaveCount(2);
  await selectFilter(page, 'Media type', 'TV');
  await expect(page).toHaveURL(/[?&]mediaType=TV/);
  await expect(page.locator('[data-testid="person-credit-grid"] app-media-card')).toHaveCount(1);
  await expect(page.locator('[data-testid="person-credit-grid"]')).toContainText('Breaking Bad');
  await selectFilter(page, 'Sort by', 'releaseDate');
  await expect(page).toHaveURL(/[?&]sortBy=releaseDate/);
  expect(personReads).toHaveLength(1);

  await page.goBack();
  await expect(page).not.toHaveURL(/[?&]sortBy=releaseDate/);
  await expect(page.getByLabel('Role', { exact: true })).toHaveValue('actor');
  await expect(page.getByLabel('Media type', { exact: true })).toHaveValue('TV');
  await page.goForward();
  await expect(page.getByLabel('Sort by', { exact: true })).toHaveValue('releaseDate');
  expect(personReads).toHaveLength(1);
  await page.reload();
  await expect(page.getByLabel('Role', { exact: true })).toHaveValue('actor');
  await expect(page.getByLabel('Media type', { exact: true })).toHaveValue('TV');
  await expect(page.getByLabel('Sort by', { exact: true })).toHaveValue('releaseDate');
  expect(personReads).toHaveLength(2);
  expect(privateChecks).toHaveLength(0);

  await page.getByRole('button', { name: 'Share', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Link copied to clipboard');
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain('/person/3?');
  expect(copied).toContain('role=actor');
  expect(copied).toContain('mediaType=TV');
  expect(copied).toContain('sortBy=releaseDate');
});

test('S7 Show more limits only the DOM and the 375px layout stacks identity first without overflow', async ({ page }) => {
  const credits = Array.from({ length: 120 }, (_, index) => ({
    ...personCredits()[0],
    id: index + 1,
    title: `Film ${index + 1}`,
    popularity: 120 - index,
    roles: [{ creditId: `cast-${index}`, type: 'CAST', character: 'Role', department: null, job: null }],
  }));
  await mockS5Api(page, { personCredits: credits });
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/person/3');
  const grid = page.locator('[data-testid="person-credit-grid"]');
  await expect(grid.locator('app-media-card')).toHaveCount(50);
  await expect(page.locator('.filmography-count')).toContainText('120 titles');
  await page.getByRole('button', { name: /Show more/ }).click();
  await expect(grid.locator('app-media-card')).toHaveCount(100);
  await page.getByRole('button', { name: /Show more/ }).click();
  await expect(grid.locator('app-media-card')).toHaveCount(120);
  await expect(page.getByRole('button', { name: /Show more/ })).toHaveCount(0);

  const dimensions = await page.evaluate(() => {
    const identity = document.querySelector('.identity-column')!.getBoundingClientRect();
    const filmography = document.querySelector('.filmography-column')!.getBoundingClientRect();
    return {
      viewport: window.innerWidth,
      page: document.documentElement.scrollWidth,
      identityTop: identity.top,
      filmographyTop: filmography.top,
      columns: getComputedStyle(document.querySelector('[data-testid="person-credit-grid"]')!).gridTemplateColumns,
    };
  });
  expect(dimensions.page).toBeLessThanOrEqual(dimensions.viewport + 1);
  expect(dimensions.identityTop).toBeLessThan(dimensions.filmographyTop);
  expect(dimensions.columns.split(' ').filter(Boolean)).toHaveLength(2);

  await page.setViewportSize({ width: 1280, height: 900 });
  const desktop = await page.evaluate(() => {
    const identity = document.querySelector('.identity-column')!.getBoundingClientRect();
    const filmography = document.querySelector('.filmography-column')!.getBoundingClientRect();
    return { identityLeft: identity.left, filmographyLeft: filmography.left };
  });
  expect(desktop.identityLeft).toBeGreaterThan(desktop.filmographyLeft);
});

test('S7 member progress uses current parent markers, unique filtered denominators and one full-set check', async ({ page }) => {
  const state = await mockS5Api(page, {
    initialPersonal: { watched: true, logCount: 4 },
    initialTvPersonal: { watched: false },
  });
  await signIn(page);
  await page.goto('/person/3');
  await expect(page.locator('.progress-text')).toHaveText("You've watched 1 of 4 · 25%");
  await expect(page.locator('.watched-indicator[data-watched="true"]')).toHaveCount(1);
  expect(state.watchedCheckRequests).toHaveLength(2);

  await selectFilter(page, 'Role', 'actor');
  await expect(page.locator('.progress-text')).toHaveText("You've watched 1 of 2 · 50%");
  await selectFilter(page, 'Role', 'director');
  await expect(page.locator('.progress-text')).toHaveText("You've watched 1 of 3 · 33%");
  await selectFilter(page, 'Media type', 'MOVIE');
  await expect(page.locator('.progress-text')).toHaveText("You've watched 1 of 2 · 50%");
  expect(state.watchedCheckRequests).toHaveLength(2);

  // Removing the current marker decreases progress even though diary history remains.
  await page.goto('/movies/details/550');
  const panel = page.locator('app-detail-action-panel');
  await panel.getByRole('button', { name: 'Remove watched marker (history is preserved)' }).click();
  await expect(panel.getByRole('button', { name: 'Mark as watched' })).toBeVisible();
  await page.goto('/person/3');
  await expect(page.locator('.progress-text')).toHaveText("You've watched 0 of 4 · 0%");

  // Diary-only and episode markers do not count; rewatches never inflate X.
  state.diary.push({ itemType: 'MOVIE', tmdbId: 550, watchedOn: '2026-12-19', entryType: 'WATCH' });
  state.personals[targetKey({ mediaType: 'EPISODE', tmdbId: 1396, seasonNumber: 1, episodeNumber: 2 })]!.watched = true;
  await page.reload();
  await expect(page.locator('.progress-text')).toHaveText("You've watched 0 of 4 · 0%");
  state.personals[targetKey({ mediaType: 'MOVIE', tmdbId: 550 })]!.watched = true;
  state.personals[targetKey({ mediaType: 'MOVIE', tmdbId: 550 })]!.logCount = 99;
  await page.reload();
  await expect(page.locator('.progress-text')).toHaveText("You've watched 1 of 4 · 25%");
});

test('S7 private progress failure is independent and retry does not refetch the public profile', async ({ page }) => {
  let fail = true;
  await mockS5Api(page, { get failWatchedCheck() { return fail; } });
  let personReads = 0;
  page.on('request', request => {
    if (new URL(request.url()).pathname === '/api/person/3') personReads++;
  });
  await signIn(page);
  await page.goto('/person/3');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Christian Bale');
  await expect(page.locator('[data-testid="person-credit-grid"] app-media-card')).toHaveCount(4);
  await expect(page.getByRole('alert')).toContainText('Failed to load watched progress');
  await expect(page.getByRole('progressbar')).toHaveCount(0);
  expect(personReads).toBe(1);

  fail = false;
  await page.getByRole('button', { name: 'Retry progress' }).click();
  await expect(page.locator('.progress-text')).toHaveText("You've watched 0 of 4 · 0%");
  expect(personReads).toBe(1);
});

test('S7 final guest journey: landing, poster, read-only details, search, Films Genre+Year and Sign In', async ({ page }) => {
  await mockS5Api(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: "Track films & shows you've watched." })).toBeVisible();
  await page.getByRole('link', { name: 'View Fight Club (1999)', exact: true }).first().click();
  await expect(page).toHaveURL(/\/movies\/details\/550$/);
  await expect(page.locator('.guest-panel')).toBeVisible();
  await expect(page.locator('app-detail-action-panel app-watched-button')).toHaveCount(0);

  const search = page.getByRole('combobox');
  await search.fill('Fight');
  await page.getByRole('option').filter({ hasText: 'Fight Club' }).click();
  await expect(page).toHaveURL(/\/movies\/details\/550$/);
  await page.locator('.top-links').getByRole('link', { name: 'Films', exact: true }).click();
  await expect(page).toHaveURL(/\/films$/);
  await page.locator('#film-filters-genre-trigger').click();
  await page.locator('#film-filters-genre-panel').getByRole('button', { name: 'Science Fiction', exact: true }).click();
  await expect(page).toHaveURL(/[?&]genreId=878/);
  await page.locator('#film-filters-date-trigger').click();
  await page.locator('#film-filters-year').fill('2024');
  await page.getByRole('button', { name: 'Apply year', exact: true }).click();
  await expect(page).toHaveURL(/[?&]year=2024/);

  await page.locator('.account').getByRole('link', { name: 'Sign In', exact: true }).click();
  await expect(page).toHaveURL(/\/login\?returnUrl=/);
  await page.getByLabel('Email').fill('test@example.com');
  await page.getByLabel('Password').fill('password123');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(/\/films\?.*genreId=878/);
  await expect(page).toHaveURL(/[?&]year=2024/);
});

test('S7 final member journey: register, log auto-watch/watchlist removal, pin, profile tabs and person progress', async ({ page }) => {
  const state = await mockS5Api(page);
  await page.goto('/register');
  await page.getByLabel('Display name').fill('Test User');
  await page.getByLabel('Email').fill('test@example.com');
  await page.getByLabel('Password').fill('password123');
  await page.getByRole('button', { name: 'Create account', exact: true }).click();
  await expect(page).toHaveURL(/\/$/);

  await page.goto('/movies/details/550');
  const panel = page.locator('app-detail-action-panel');
  await panel.getByRole('button', { name: 'Add to watchlist', exact: true }).click();
  await expect(panel.getByRole('button', { name: 'Remove from watchlist', exact: true })).toBeVisible();
  await panel.getByRole('button', { name: 'Review or log...' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Review (optional)').fill('S7 member review');
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  const movieKey = targetKey({ mediaType: 'MOVIE', tmdbId: 550 });
  expect(state.personals[movieKey]?.watched).toBe(true);
  expect(state.personals[movieKey]?.inWatchlist).toBe(false);
  expect(state.diary).toHaveLength(1);

  await panel.getByRole('button', { name: 'Add to favorites', exact: true }).click();
  await expect(panel.getByRole('button', { name: 'Remove from favorites', exact: true })).toBeVisible();
  await page.goto('/profile');
  await expect(page.getByRole('heading', { name: 'Test User', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Edit Favorites', exact: true }).first().click();
  await page.locator('.pin-candidate').filter({ hasText: 'Fight Club' }).getByRole('button', { name: 'Pin to slot 1', exact: true }).click();
  await expect(page.locator('.pin-slot').first()).toContainText('Fight Club');

  await page.locator('#profile-tab-watched').click();
  await expect(page.getByRole('heading', { name: 'Watched', exact: true })).toBeVisible();
  await page.locator('#profile-tab-diary').click();
  await expect(page.locator('.diary-row')).toContainText('Fight Club');
  await page.locator('#profile-tab-reviews').click();
  await expect(page.getByText('S7 member review', { exact: false })).toBeVisible();
  await page.locator('#profile-tab-profile').click();
  await expect(page.locator('.pin-slot').first()).toContainText('Fight Club');

  await page.goto('/person/3');
  await expect(page.locator('.progress-text')).toHaveText("You've watched 1 of 4 · 25%");
  await selectFilter(page, 'Role', 'actor');
  await expect(page.locator('.progress-text')).toHaveText("You've watched 1 of 2 · 50%");
  await selectFilter(page, 'Media type', 'TV');
  await expect(page.locator('.progress-text')).toHaveText("You've watched 0 of 1 · 0%");
});

test('S7 375px member navigation, account menu, search, details and log modal remain usable', async ({ page }) => {
  await mockS5Api(page);
  await signIn(page);
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/movies/details/550');
  const bottomItems = page.locator('.bottom-nav-item');
  await expect(bottomItems).toHaveCount(5);
  expect(await bottomItems.allTextContents()).toEqual(['Home', 'Search', 'Log', 'Activity', 'Profile']);
  await expect(page.locator('.bottom-nav a[href="/watchlist"]')).toHaveCount(0);

  const account = page.locator('.account-btn');
  await account.click();
  await expect(account).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('#account-navigation-menu')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(account).toHaveAttribute('aria-expanded', 'false');
  await expect(account).toBeFocused();

  await page.locator('.bottom-nav a[href="/search"]').click();
  await expect(page).toHaveURL(/\/search$/);
  await page.locator('#search-query').fill('Another');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(page).toHaveURL(/\/search\?q=Another/);
  await page.getByRole('link', { name: 'Another Film', exact: true }).first().click();
  await expect(page).toHaveURL(/\/movies\/details\/551$/);
  await page.goto('/movies/details/550');
  const panel = page.locator('app-detail-action-panel');
  await panel.getByRole('button', { name: 'Review or log...' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  const dimensions = await page.evaluate(() => ({ viewport: innerWidth, page: document.documentElement.scrollWidth }));
  expect(dimensions.page).toBeLessThanOrEqual(dimensions.viewport + 1);
  await page.getByRole('button', { name: 'Close log dialog' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});
