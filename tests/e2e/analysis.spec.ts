import { expect, test } from '@playwright/test';
import { expectReadableBoardSquares } from './boardSize';

test.use({ serviceWorkers: 'block' });

test('live analysis suggests a move and updates after a free move', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/analysis');

  await expect(page.getByRole('heading', { name: 'Live analysis' })).toBeVisible();
  await expect(page.getByText('White to move')).toBeVisible();
  await expect(page.getByText('Best move', { exact: true })).toBeVisible({ timeout: 100_000 });
  await expect(page.locator('[data-arrow][data-tone="best"]')).toHaveCount(1);

  await page.getByRole('button', { name: 'e2, white pawn' }).click();
  await expect(page.getByRole('button', { name: 'e4, empty' })).toHaveAttribute(
    'data-legal',
    'true',
  );
  await page.getByRole('button', { name: 'e4, empty' }).click();

  await expect(page.getByRole('region', { name: 'Move history' }).getByText('1. e4')).toBeVisible();
  await expect(page.getByText('Black to move')).toBeVisible();
  await expect(page.getByText('Best move', { exact: true })).toBeVisible({ timeout: 100_000 });
  const history = page.getByRole('region', { name: 'Move history' });
  await expect(history.locator('li[data-classification]')).toHaveCount(1);
  await expect(page.locator('[data-classification-icon]')).toHaveCount(1);

  await page.getByRole('button', { name: 'Undo move' }).click();
  await expect(
    page.getByRole('group', { name: 'Chess analysis board at Starting position' }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Undo move' })).toBeDisabled();

  await page.setViewportSize({ width: 320, height: 568 });
  await expectReadableBoardSquares(page);
  const hasHorizontalOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(hasHorizontalOverflow).toBe(false);
});
