import { expect, test, type Page } from '@playwright/test';
import { findSmallTapTargets } from './tapTargets';

test.use({ serviceWorkers: 'block' });

interface HomeMetrics {
  button: { top: number; bottom: number; left: number; right: number } | null;
  nav: { top: number; bottom: number } | null;
  coveredByNav: boolean;
  buttonCenterHitsButton: boolean;
}

async function measureSyncButton(page: Page): Promise<HomeMetrics> {
  return page.evaluate(() => {
    const nav = document.querySelector('nav[aria-label="Primary mobile"]');
    const button = Array.from(document.querySelectorAll('button')).find(
      (candidate) => candidate.textContent?.trim() === 'Sync games',
    );
    const navRect = nav?.getBoundingClientRect();
    const buttonRect = button?.getBoundingClientRect();
    const box = buttonRect
      ? {
          top: Math.round(buttonRect.top),
          bottom: Math.round(buttonRect.bottom),
          left: Math.round(buttonRect.left),
          right: Math.round(buttonRect.right),
        }
      : null;
    const coveredByNav = Boolean(
      navRect &&
      buttonRect &&
      buttonRect.left < navRect.right &&
      buttonRect.right > navRect.left &&
      buttonRect.top < navRect.bottom &&
      buttonRect.bottom > navRect.top,
    );
    const center = buttonRect
      ? document.elementFromPoint(
          buttonRect.left + buttonRect.width / 2,
          buttonRect.top + buttonRect.height / 2,
        )
      : null;
    return {
      button: box,
      nav: navRect ? { top: Math.round(navRect.top), bottom: Math.round(navRect.bottom) } : null,
      coveredByNav,
      buttonCenterHitsButton: Boolean(center && button?.contains(center)),
    };
  });
}

test('keeps the mobile onboarding Sync games CTA above the bottom nav', async ({ page }) => {
  for (const viewport of [
    { width: 390, height: 844 },
    { width: 375, height: 667 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Welcome to Chess Shinpo' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sync games' })).toBeVisible();
    await expect(page.getByText('Local-only')).toBeVisible();

    const metrics = await measureSyncButton(page);
    expect(metrics.nav).not.toBeNull();
    expect(metrics.button).not.toBeNull();
    expect(metrics.coveredByNav).toBe(false);
    expect(metrics.button?.top).toBeGreaterThanOrEqual(0);
    expect(metrics.button?.bottom).toBeLessThanOrEqual(metrics.nav?.top ?? 0);
    expect(metrics.buttonCenterHitsButton).toBe(true);

    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(hasHorizontalOverflow).toBe(false);
    expect(
      await findSmallTapTargets(page),
      `small tap targets on mobile onboarding at ${viewport.width}x${viewport.height}`,
    ).toEqual([]);
  }
});

test('keeps the Sync games CTA clear of the nav when scrolled into view at 320px', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/');
  const button = page.getByRole('button', { name: 'Sync games' });
  await expect(button).toBeAttached();
  await page.evaluate(() => {
    const target = Array.from(document.querySelectorAll('button')).find(
      (candidate) => candidate.textContent?.trim() === 'Sync games',
    );
    target?.scrollIntoView({ block: 'center', behavior: 'instant' });
  });

  const metrics = await measureSyncButton(page);
  expect(metrics.nav).not.toBeNull();
  expect(metrics.button).not.toBeNull();
  expect(metrics.coveredByNav).toBe(false);
  expect(metrics.buttonCenterHitsButton).toBe(true);
});
