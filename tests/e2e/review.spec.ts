import { expect, test } from '@playwright/test';

test.use({ serviceWorkers: 'block' });

const ARCHIVES_PATH = '/api/chesscom/player/testuser/games/archives';
const MONTH_PATH = '/api/chesscom/player/testuser/games/2026/12';
const UPSTREAM_MONTH_URL = 'https://api.chess.com/pub/player/testuser/games/2026/12';

const PGN = `[Event "Live Chess"]
[Site "Chess.com"]
[Date "2026.12.20"]
[White "testuser"]
[Black "rival"]
[Result "*"]
[ECO "C20"]
[ECOUrl "https://www.chess.com/openings/Kings-Pawn-Opening"]
[WhiteElo "1200"]
[BlackElo "1180"]
[TimeControl "600"]

1. e4 e5 2. Qh5 Nc6 *`;

const GAME_RECORD = {
  url: 'https://www.chess.com/game/live/501',
  pgn: PGN,
  time_control: '600',
  end_time: 1767225600,
  rated: true,
  uuid: 'e2e-review-1',
  time_class: 'rapid',
  rules: 'chess',
  eco: 'https://www.chess.com/openings/Kings-Pawn-Opening',
  white: { username: 'testuser', rating: 1200, result: 'win' },
  black: { username: 'rival', rating: 1180, result: 'resigned' },
};

test('analyzes a game locally and keeps the review after reload', async ({ page }) => {
  test.setTimeout(120_000);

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
  await expect(page).toHaveURL(/\/games\/e2e-review-1$/);
  await expect(page.getByText('Not analyzed')).toBeVisible();
  await expect(page.getByRole('img', { name: 'Evaluation unavailable' })).toBeVisible();

  await page.getByRole('button', { name: 'Analyze game' }).click();
  await expect(page.getByText('Analyzed · depth 12')).toBeVisible({ timeout: 100_000 });

  await expect(page.getByText('Accuracy')).toBeVisible();
  await expect(page.getByRole('img', { name: 'Evaluation chart across 4 plies' })).toBeVisible();

  await page.getByRole('button', { name: 'Moves', exact: true }).click();
  await expect(page.getByText('2 moves · 4 plies')).toBeVisible();
  await expect(page.getByRole('button', { name: 'e4' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Qh5' })).toBeVisible();

  await page.reload();
  await expect(page.getByText('Analyzed · depth 12')).toBeVisible();
  await expect(page.getByRole('img', { name: 'Evaluation chart across 4 plies' })).toBeVisible();
});
