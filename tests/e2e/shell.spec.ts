import { expect, test } from '@playwright/test';

test('shell loads and navigates between pages', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByRole('heading', { name: 'Welcome to Chess Shinpo' })).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Turn your last game into your next lesson.' }),
  ).toBeVisible();

  const primaryNav = page.getByRole('navigation', { name: 'Primary' });

  await primaryNav.getByRole('link', { name: 'Games' }).click();
  await expect(page).toHaveURL(/\/games$/);
  await expect(page.getByRole('heading', { name: 'Your games' })).toBeVisible();

  await primaryNav.getByRole('link', { name: 'Practice' }).click();
  await expect(page).toHaveURL(/\/puzzles$/);
  await expect(page.getByRole('heading', { name: 'Your puzzles' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Practice sections' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Lessons' })).toHaveAttribute('href', '/lessons');

  await primaryNav.getByRole('link', { name: 'Progress' }).click();
  await expect(page).toHaveURL(/\/progress$/);
  await expect(page.getByRole('heading', { name: 'Your progress' })).toBeVisible();

  await primaryNav.getByRole('link', { name: 'Home' }).click();
  await expect(page).toHaveURL(/\/$/);
});

test('theme toggle switches between light and dark', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

  await page.getByRole('button', { name: 'Switch to dark theme' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

  await page.getByRole('button', { name: 'Switch to light theme' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

test('language toggle switches language from the header on any page', async ({ page }) => {
  await page.goto('/games');
  await expect(page.getByRole('heading', { name: 'Your games' })).toBeVisible();

  await page.getByRole('button', { name: 'Switch to French' }).click();
  await expect(page.getByRole('heading', { name: 'Vos parties' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr');

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Vos parties' })).toBeVisible();

  await page.getByRole('button', { name: 'Passer en anglais' }).click();
  await expect(page.getByRole('heading', { name: 'Your games' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});

test('mobile viewport uses the bottom navigation', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');

  await expect(page.getByRole('navigation', { name: 'Primary', exact: true })).toBeHidden();
  const mobileNav = page.getByRole('navigation', { name: 'Primary mobile' });
  await expect(mobileNav).toBeVisible();

  await mobileNav.getByRole('link', { name: 'Games' }).click();
  await expect(page).toHaveURL(/\/games$/);
  await expect(page.getByRole('heading', { name: 'Your games' })).toBeVisible();
  await expect(mobileNav.getByRole('link', { name: 'Games' })).toHaveAttribute(
    'aria-current',
    'page',
  );
});

test('installed shell loads offline', async ({ page, context }) => {
  await page.goto('/');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });

  // Wait until the page is controlled by the service worker, then verify a full offline reload.
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, undefined, {
    timeout: 20_000,
  });

  await context.setOffline(true);
  await page.reload({ waitUntil: 'domcontentloaded' });

  await expect(page.getByRole('heading', { name: 'Welcome to Chess Shinpo' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Primary' })).toBeVisible();

  await context.setOffline(false);
});
