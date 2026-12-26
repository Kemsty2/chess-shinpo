import { expect, test } from '@playwright/test';

test.use({ serviceWorkers: 'block' });

const USERNAME = 'batchuser';
const ARCHIVES_PATH = `/api/chesscom/player/${USERNAME}/games/archives`;
const MONTH_PATH = `/api/chesscom/player/${USERNAME}/games/2026/12`;
const UPSTREAM_MONTH_URL = `https://api.chess.com/pub/player/${USERNAME}/games/2026/12`;

const PGN_ONE = `[Event "Live Chess"]
[Site "Chess.com"]
[Date "2026.12.20"]
[White "${USERNAME}"]
[Black "rival-one"]
[Result "*"]
[WhiteElo "1200"]
[BlackElo "1180"]
[TimeControl "600"]

1. e4 e5 *`;

const PGN_TWO = `[Event "Live Chess"]
[Site "Chess.com"]
[Date "2026.12.21"]
[White "${USERNAME}"]
[Black "rival-two"]
[Result "*"]
[WhiteElo "1210"]
[BlackElo "1190"]
[TimeControl "600"]

1. d4 d5 *`;

const GAME_RECORDS = [
  {
    url: 'https://www.chess.com/game/live/601',
    pgn: PGN_ONE,
    time_control: '600',
    end_time: 1767225600,
    rated: true,
    uuid: 'e2e-batch-1',
    time_class: 'rapid',
    rules: 'chess',
    white: { username: USERNAME, rating: 1200, result: 'win' },
    black: { username: 'rival-one', rating: 1180, result: 'resigned' },
  },
  {
    url: 'https://www.chess.com/game/live/602',
    pgn: PGN_TWO,
    time_control: '600',
    end_time: 1767312000,
    rated: true,
    uuid: 'e2e-batch-2',
    time_class: 'rapid',
    rules: 'chess',
    white: { username: USERNAME, rating: 1210, result: 'win' },
    black: { username: 'rival-two', rating: 1190, result: 'resigned' },
  },
];

test('analyzes a batch of games and keeps results after reload', async ({ page }) => {
  test.setTimeout(180_000);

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
        body: JSON.stringify({ games: GAME_RECORDS }),
      });
    }
    return route.fulfill({ status: 404, contentType: 'application/json', body: '{}' });
  });

  await page.goto('/games');
  await page.getByLabel('Chess.com username').fill(USERNAME);
  await page.getByRole('button', { name: 'More options' }).click();
  await page.getByRole('button', { name: '3 months' }).click();
  await page.getByRole('button', { name: 'Sync games' }).click();
  await expect(
    page.getByText('Sync complete — 2 games from 1 month. Library: 2 games.'),
  ).toBeVisible();

  await page.getByRole('button', { name: 'Batch analyze' }).click();
  await page.getByRole('button', { name: 'Select this page' }).click();
  await expect(page.getByText('2 games selected')).toBeVisible();
  await page.getByRole('button', { name: 'Analyze 2 games' }).click();

  const primaryNav = page.getByRole('navigation', { name: 'Primary' });
  await primaryNav.getByRole('link', { name: 'Home' }).click();
  await expect(page.getByRole('heading', { name: /Welcome back/ })).toBeVisible();
  await primaryNav.getByRole('link', { name: 'Games' }).click();

  await expect(page.getByRole('heading', { name: 'Batch analysis complete' })).toBeVisible({
    timeout: 150_000,
  });
  await expect(page.getByText('Analyzed 2 of 2 games.', { exact: true })).toBeVisible();
  await expect(page.getByText(/analyzed · depth 12/i)).toHaveCount(2);

  await page.reload();
  await expect(page.getByText(/analyzed · depth 12/i)).toHaveCount(2);
});
