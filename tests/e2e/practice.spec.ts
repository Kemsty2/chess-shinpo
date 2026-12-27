import { expect, test } from '@playwright/test';
import { findSmallTapTargets } from './tapTargets';

test.use({ serviceWorkers: 'block' });

const ARCHIVES_PATH = '/api/chesscom/player/testuser/games/archives';
const MONTH_PATH = '/api/chesscom/player/testuser/games/2026/12';
const UPSTREAM_MONTH_URL = 'https://api.chess.com/pub/player/testuser/games/2026/12';

const PGN = `[Event "Live Chess"]
[Site "Chess.com"]
[Date "2026.12.20"]
[White "testuser"]
[Black "rival"]
[Result "0-1"]
[ECO "C20"]
[ECOUrl "https://www.chess.com/openings/Kings-Pawn-Opening"]
[WhiteElo "1200"]
[BlackElo "1180"]
[TimeControl "600"]

1. e4 e5 2. Qh5 Nc6 3. Qxe5+ Nxe5 0-1`;

const GAME_RECORD = {
  url: 'https://www.chess.com/game/live/601',
  pgn: PGN,
  time_control: '600',
  end_time: 1767225600,
  rated: true,
  uuid: 'e2e-practice-1',
  time_class: 'rapid',
  rules: 'chess',
  eco: 'https://www.chess.com/openings/Kings-Pawn-Opening',
  white: { username: 'testuser', rating: 1200, result: 'checkmated' },
  black: { username: 'rival', rating: 1180, result: 'win' },
};

test('turns analyzed mistakes into puzzles, lessons and progress', async ({ page }) => {
  test.setTimeout(150_000);

  await page.route('**/api/chesscom/**', (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname === ARCHIVES_PATH) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ archives: [UPSTREAM_MONTH_URL] }),
      });
    }
    if (pathname === MONTH_PATH) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ games: [GAME_RECORD] }),
      });
    }
    return route.fulfill({ status: 404, contentType: 'application/json', body: '{}' });
  });

  await page.goto('/games');
  await page.getByLabel('Chess.com username').fill('testuser');
  await page.getByRole('button', { name: 'More options' }).click();
  await page.getByRole('button', { name: '3 months' }).click();
  await page.getByRole('button', { name: 'Sync games' }).click();
  await expect(
    page.getByText('Sync complete — 1 game from 1 month. Library: 1 game.'),
  ).toBeVisible();

  await page.getByRole('link', { name: /vs\. rival/ }).click();
  await expect(page).toHaveURL(/\/games\/e2e-practice-1$/);
  await page.getByRole('button', { name: 'Analyze game' }).click();
  await expect(page.getByText('Analyzed · depth 12')).toBeVisible({ timeout: 100_000 });

  const primaryNav = page.getByRole('navigation', { name: 'Primary' });
  await primaryNav.getByRole('link', { name: 'Practice' }).click();
  await expect(page).toHaveURL(/\/puzzles$/);
  await expect(page.getByRole('heading', { name: 'Your puzzles' })).toBeVisible();
  await page.getByRole('button', { name: 'Start puzzles' }).click();
  await expect(page).toHaveURL(/\/puzzles\/play$/);
  await expect(page.getByRole('heading', { name: /to play$/ })).toBeVisible({ timeout: 15_000 });

  let finished = false;
  for (let index = 0; index < 10 && !finished; index += 1) {
    await page.getByRole('button', { name: 'Show solution' }).click();
    await expect(page.getByRole('button', { name: 'Retry puzzle' })).toBeVisible();
    await expect(page.locator('[data-arrow][data-tone="best"]').first()).toBeVisible();
    await page.getByRole('button', { name: /^(Next puzzle|See results)$/ }).click();
    finished = await page
      .getByRole('heading', { name: 'Session complete' })
      .isVisible()
      .catch(() => false);
  }
  await expect(page.getByRole('heading', { name: 'Session complete' })).toBeVisible();
  await expect(page.getByText(/Solved 0 of \d+\./)).toBeVisible();

  await page.getByRole('button', { name: 'Back to puzzles' }).click();
  await expect(page).toHaveURL(/\/puzzles$/);
  await expect(page.getByRole('heading', { name: "You're caught up" })).toBeVisible();

  await page.getByRole('link', { name: 'Lessons' }).click();
  await expect(page).toHaveURL(/\/lessons$/);
  const themes = page.getByRole('list', { name: 'Lesson themes' });
  await expect(themes.getByRole('link').first()).toBeVisible();
  await themes.getByRole('link').first().click();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Concept' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Your examples' })).toBeVisible();
  await expect(page.getByRole('img', { name: /Example position/ }).first()).toBeVisible();

  await primaryNav.getByRole('link', { name: 'Progress' }).click();
  await expect(page).toHaveURL(/\/progress$/);
  await expect(page.getByRole('heading', { name: 'Your progress' })).toBeVisible();
  const summary = page.getByRole('region', { name: 'Progress summary' });
  await expect(summary.getByText('Accuracy')).toBeVisible();
  await expect(summary.getByText('Blunder rate')).toBeVisible();
  await expect(page.getByRole('list', { name: 'Recent activity' })).toContainText('Missed puzzle');
  await expect(page.getByRole('img', { name: /Accuracy trend across \d+ games?/ })).toBeVisible();

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Your progress' })).toBeVisible();
  await expect(page.getByRole('list', { name: 'Recent activity' })).toContainText('Missed puzzle');

  await page.setViewportSize({ width: 390, height: 844 });
  const mobileRoutes: Array<[string, () => Promise<unknown>]> = [
    ['/', () => page.getByRole('heading', { name: /^Welcome back/ }).waitFor()],
    ['/games', () => page.locator('#game-search').waitFor()],
    ['/puzzles', () => page.getByRole('heading', { name: 'Your puzzles' }).waitFor()],
    ['/progress', () => page.getByRole('heading', { name: 'Your progress' }).waitFor()],
    ['/settings', () => page.getByRole('heading', { name: 'Settings' }).waitFor()],
  ];
  for (const [path, ready] of mobileRoutes) {
    await page.goto(path);
    await ready();
    await page.waitForTimeout(250);
    expect(await findSmallTapTargets(page), `small tap targets on ${path}`).toEqual([]);
  }

  await page.goto('/games');
  await page.locator('#game-search').waitFor();
  await page.getByRole('button', { name: /^Filters/ }).click();
  await expect(page.locator('#games-advanced-filters')).toBeVisible();
  expect(await findSmallTapTargets(page), 'small tap targets with games filters open').toEqual([]);

  await page.goto('/settings');
  await page.getByRole('heading', { name: 'Settings' }).waitFor();
  await page.getByRole('button', { name: 'Clear all local data' }).click();
  await expect(page.getByRole('dialog', { name: 'Clear all local data?' })).toBeVisible();
  expect(await findSmallTapTargets(page), 'small tap targets in the clear-data dialog').toEqual([]);
});
