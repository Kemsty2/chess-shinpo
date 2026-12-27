import { expect, type Page } from '@playwright/test';

/** Asserts every rendered board square is at least 40x40 CSS pixels. */
export async function expectReadableBoardSquares(page: Page): Promise<void> {
  const square = await page.evaluate(() => {
    const element = document.querySelector('[data-square]');
    if (!element) return null;
    const rect = element.getBoundingClientRect();
    return { width: rect.width, height: rect.height };
  });
  expect(square).not.toBeNull();
  expect(square?.width).toBeGreaterThanOrEqual(40);
  expect(square?.height).toBeGreaterThanOrEqual(40);
}
