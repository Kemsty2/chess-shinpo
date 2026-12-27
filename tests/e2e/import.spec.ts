import { expect, test } from '@playwright/test';
import { expectReadableBoardSquares } from './boardSize';

test.use({ serviceWorkers: 'block' });

const PGN = `[Event "rated blitz game"]
[Site "En Croissant"]
[Date "2026.12.20"]
[White "testuser"]
[Black "rival"]
[Result "1-0"]
[WhiteElo "1500"]
[BlackElo "1480"]
[TimeControl "300+2"]
[ECO "C20"]
[Opening "King's Pawn Game"]

1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0`;

const LICHESS_RECORD = {
  id: 'abc12345',
  rated: true,
  variant: 'standard',
  speed: 'blitz',
  status: 'mate',
  createdAt: 1767225600000,
  lastMoveAt: 1767225700000,
  winner: 'white',
  opening: { eco: 'C20', name: "King's Pawn Game" },
  clock: { initial: 300, increment: 2 },
  players: {
    white: { user: { name: 'TestUser', id: 'testuser' }, rating: 1500 },
    black: { user: { name: 'rival', id: 'rival' }, rating: 1480 },
  },
  pgn: PGN,
};

test('imports a PGN export from En Croissant', async ({ page }) => {
  await page.goto('/games');
  await page.getByRole('tab', { name: 'PGN file' }).click();
  await page.getByLabel('Choose PGN file').setInputFiles({
    name: 'en-croissant.pgn',
    mimeType: 'text/plain',
    buffer: Buffer.from(PGN),
  });
  await page.getByLabel('Your username (optional)').fill('testuser');
  await page.getByRole('button', { name: 'Import PGN games' }).click();

  await expect(page.getByText('Imported 1 game. Library: 1 game.')).toBeVisible();
  const gameLink = page.getByRole('link', { name: /vs\. rival/ });
  await expect(gameLink).toBeVisible();
  await expect(gameLink).toContainText('Dec 20, 2026');
  await expect(gameLink).toContainText("King's Pawn Game · Blitz · 5+2");
  await expect(page.getByText('Showing 1 of 1 game')).toBeVisible();
  await gameLink.click();
  await expect(page).toHaveURL(/\/games\/pgn%3A[0-9a-f]{16}$/);
  await expect(page.getByRole('heading', { name: 'testuser vs. rival' })).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  const analyzeButton = page.getByRole('button', { name: 'Analyze game' });
  await expect(analyzeButton).toBeVisible();
  const analyzeBox = await analyzeButton.boundingBox();
  const mobileNavBox = await page.locator('nav[aria-label="Primary mobile"]').boundingBox();
  expect(analyzeBox).not.toBeNull();
  expect(mobileNavBox).not.toBeNull();
  expect(analyzeBox!.y).toBeGreaterThanOrEqual(0);
  expect(analyzeBox!.y + analyzeBox!.height).toBeLessThanOrEqual(mobileNavBox!.y);

  await page.setViewportSize({ width: 320, height: 568 });
  await page.locator('[data-square]').first().waitFor();
  await expectReadableBoardSquares(page);
  const hasHorizontalOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(hasHorizontalOverflow).toBe(false);
});

test('keeps the PGN username input compact across viewports', async ({ page }) => {
  for (const viewport of [
    { width: 390, height: 844 },
    { width: 320, height: 568 },
    { width: 1440, height: 900 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto('/games');
    await page.getByRole('tab', { name: 'PGN file' }).click();
    const input = page.getByLabel('Your username (optional)');
    await expect(input).toBeVisible();
    const box = await input.boundingBox();
    expect(box).not.toBeNull();
    expect(box?.height).toBeGreaterThanOrEqual(44);
    expect(box?.height).toBeLessThanOrEqual(48);
    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(hasHorizontalOverflow).toBe(false);
  }
});

test('syncs public games from Lichess', async ({ page }) => {
  await page.route('**/api/lichess/**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/x-ndjson',
      body: `${JSON.stringify(LICHESS_RECORD)}\n`,
    }),
  );

  await page.goto('/games');
  await page.getByRole('tab', { name: 'Lichess' }).click();
  await page.getByLabel('Lichess username').fill('testuser');
  await page.getByRole('button', { name: 'Sync Lichess games' }).click();

  await expect(
    page.getByText('Lichess sync complete — 1 game imported. Library: 1 game.'),
  ).toBeVisible();
  const gameLink = page.getByRole('link', { name: /vs\. rival/ });
  await expect(gameLink).toBeVisible();
  await expect(gameLink).toContainText("King's Pawn Game · Blitz · 5+2");
  await gameLink.click();
  await expect(page).toHaveURL(/\/games\/lichess%3Aabc12345$/);
  await expect(page.getByRole('heading', { name: 'TestUser vs. rival' })).toBeVisible();
});
