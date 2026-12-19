import { expect, test } from '@playwright/test';
import { mockS5Api, signIn, targetKey } from './s5-mocks';

test('guest Diary guard preserves the complete return URL and resolves to the profile Diary tab', async ({ page }) => {
  await mockS5Api(page);
  await page.goto('/diary?year=2026&mediaType=EPISODE&page=2');
  await expect(page).toHaveURL(/\/login\?returnUrl=/);
  expect(decodeURIComponent(page.url())).toContain('/diary?year=2026&mediaType=EPISODE&page=2');

  await page.getByLabel('Email').fill('test@example.com');
  await page.getByLabel('Password').fill('password123');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(/\/profile\?.*tab=diary/);
  await expect(page).toHaveURL(/[?&]year=2026/);
  await expect(page).toHaveURL(/[?&]mediaType=EPISODE/);
  await expect(page.getByRole('heading', { name: 'Diary', exact: true })).toBeVisible();
});

test('member can pin and unpin a current Like without unliking it', async ({ page }) => {
  const state = await mockS5Api(page, {
    initialPersonal: { favorite: true, rating: 8, watched: true, logCount: 1 },
    initialAnotherPersonal: { favorite: true },
  });
  await signIn(page);
  await page.goto('/profile');
  await expect(page.getByRole('heading', { name: 'Test User', exact: true })).toBeVisible();
  await expect(page.locator('.pin-slot')).toHaveCount(4);
  await expect(page.locator('.profile-head')).not.toContainText('test@example.com');

  await page.getByRole('button', { name: 'Edit Favorites', exact: true }).first().click();
  const candidates = page.locator('.pin-candidate');
  await expect(candidates).toHaveCount(2);
  await candidates.first().getByRole('button', { name: 'Pin to slot 1', exact: true }).click();
  await expect(page.locator('.pin-slot').first()).toContainText('Fight Club');
  expect(state.pins[0]['favoriteItemId']).not.toBeNull();

  await page.getByRole('button', { name: 'Remove pin', exact: true }).click();
  await expect(page.locator('.pin-slot').first()).toContainText('Empty slot 1');
  expect(state.personals[targetKey({ mediaType: 'MOVIE', tmdbId: 550 })]?.favorite).toBe(true);
});

test('member log appears in Diary and Reviews and the 375px Diary has no page overflow', async ({ page }) => {
  const state = await mockS5Api(page);
  await signIn(page);
  await page.goto('/movies/details/550');
  const panel = page.locator('app-detail-action-panel');
  await panel.getByRole('button', { name: 'Review or log...' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Review (optional)').fill('S6 diary review');
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  expect(state.diary).toHaveLength(1);

  await page.goto('/profile?tab=diary');
  await expect(page.getByRole('link', { name: 'Review', exact: true })).toBeVisible();
  await expect(page.locator('.diary-row')).toContainText('Fight Club');
  await page.goto('/profile?tab=reviews');
  await expect(page.getByText('S6 diary review', { exact: false })).toBeVisible();
  await expect(page.locator('.review-card img').first()).toHaveAttribute('src', /no-poster|assets/);

  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/profile?tab=diary');
  await expect(page.locator('.diary-row')).toBeVisible();
  const dimensions = await page.evaluate(() => ({
    viewport: window.innerWidth,
    page: document.documentElement.scrollWidth,
  }));
  expect(dimensions.page).toBeLessThanOrEqual(dimensions.viewport + 1);
});

test('watchlist inline add refreshes rows and treats a repeated selection as a duplicate', async ({ page }) => {
  await mockS5Api(page);
  await signIn(page);
  await page.goto('/watchlist');
  const search = page.locator('#watchlist-add-search');
  await search.fill('Another');
  await page.getByRole('option').filter({ hasText: 'Another Film' }).click();
  await expect(page.locator('.add-message')).toContainText('Another Film added to your watchlist.');
  await expect(page.locator('app-watchlist-card').filter({ hasText: 'Another Film' })).toBeVisible();

  await search.fill('Another');
  await page.getByRole('option').filter({ hasText: 'Another Film' }).click();
  await expect(page.locator('.add-message')).toContainText('Another Film is already in your watchlist.');
});
