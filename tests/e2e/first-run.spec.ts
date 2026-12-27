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
[Result "0-1"]
[ECO "C20"]
[ECOUrl "https://www.chess.com/openings/Kings-Pawn-Opening"]
[WhiteElo "1200"]
[BlackElo "1180"]
[TimeControl "600"]

1. e4 e5 2. Qh5 Nc6 3. Qxe5+ Nxe5 0-1`;

const GAME_RECORD = {
  url: 'https://www.chess.com/game/live/700',
  pgn: PGN,
  time_control: '600',
  end_time: 1767225600,
  rated: true,
  uuid: 'e2e-first-run-1',
  time_class: 'rapid',
  rules: 'chess',
  eco: 'https://www.chess.com/openings/Kings-Pawn-Opening',
  white: { username: 'testuser', rating: 1200, result: 'checkmated' },
  black: { username: 'rival', rating: 1180, result: 'win' },
};

test('new user connects from Home, analyzes in one click and lands in practice', async ({
  page,
}) => {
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
        body: JSON.stringify({ games: [GAME_RECORD] }),
      });
    }
    return route.fulfill({ status: 404, contentType: 'application/json', body: '{}' });
  });

  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Welcome to Chess Shinpo' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Import your games' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Lichess' })).toBeVisible();

  await page.getByLabel('Chess.com username').fill('testuser');
  await page.getByRole('button', { name: 'Sync games' }).click();

  await expect(
    page.getByText('Sync complete — 1 game from 1 month. Library: 1 game.'),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Analyze next game' }).click();
  await expect(page).toHaveURL(/\/games\/e2e-first-run-1\?analyze=quick$/);
  await expect(page.getByText('Analyzed · depth 12')).toBeVisible({ timeout: 100_000 });

  await page.getByRole('button', { name: 'Practice these mistakes' }).click();
  await expect(page).toHaveURL(/\/puzzles\/play$/);
  await expect(page.getByRole('heading', { name: /to play$/ })).toBeVisible({ timeout: 15_000 });
});
