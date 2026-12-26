import { readFile } from 'node:fs/promises';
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
[Result "1-0"]
[ECO "C20"]
[ECOUrl "https://www.chess.com/openings/Kings-Pawn-Opening"]
[WhiteElo "1200"]
[BlackElo "1180"]
[TimeControl "600"]

1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0`;

const GAME_RECORD = {
  url: 'https://www.chess.com/game/live/500',
  pgn: PGN,
  time_control: '600',
  end_time: 1767225600,
  rated: true,
  uuid: 'e2e-game-1',
  time_class: 'rapid',
  rules: 'chess',
  eco: 'https://www.chess.com/openings/Kings-Pawn-Opening',
  white: { username: 'testuser', rating: 1200, result: 'win' },
  black: { username: 'rival', rating: 1180, result: 'checkmated' },
};

test('syncs chess.com games, filters the library and replays a game', async ({ page }) => {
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
        body: JSON.stringify({
          games: [
            GAME_RECORD,
            {
              uuid: 'opponent-only',
              white: { username: 'a', result: 'win' },
              black: { username: 'b', result: 'resigned' },
              pgn: PGN,
            },
          ],
        }),
      });
    }
    return route.fulfill({ status: 404, contentType: 'application/json', body: '{}' });
  });

  await page.goto('/games');
  await expect(page.getByRole('heading', { name: 'Your games' })).toBeVisible();
  await expect(page.getByLabel('Chess.com username')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sync games' })).toBeDisabled();

  await page.getByLabel('Chess.com username').fill('testuser');
  await page.getByRole('button', { name: 'More options' }).click();
  await page.getByRole('button', { name: '3 months' }).click();
  await page.getByRole('button', { name: 'Sync games' }).click();

  await expect(
    page.getByText('Sync complete — 1 game from 1 month. Library: 1 game.'),
  ).toBeVisible();

  const gameLink = page.getByRole('link', { name: /vs\. rival/ });
  await expect(gameLink).toBeVisible();
  await expect(gameLink).toContainText('Kings Pawn Opening · Rapid · 10 min');
  await expect(gameLink).toContainText('White · Rated');
  await expect(page.getByText('Showing 1 of 1 game')).toBeVisible();
  await expect(page.getByLabel('Per page')).toHaveValue('10');

  // Search with no matches -> clear filters restores the list and empties the search.
  await page.getByLabel('Search').fill('no-such-opponent');
  await expect(page.getByRole('heading', { name: 'No games match these filters' })).toBeVisible();
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(gameLink).toBeVisible();
  await expect(page.getByLabel('Search')).toHaveValue('');

  // Result filter with no matches -> clear filters restores the list.
  await page
    .getByRole('group', { name: 'Filter by result' })
    .getByRole('button', { name: 'Loss' })
    .click();
  await expect(page.getByRole('heading', { name: 'No games match these filters' })).toBeVisible();
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(gameLink).toBeVisible();

  // Open the game viewer and step through the moves.
  await gameLink.click();
  await expect(page).toHaveURL(/\/games\/e2e-game-1$/);
  await expect(page.getByRole('heading', { name: 'testuser vs. rival' })).toBeVisible();
  await expect(page.getByRole('img', { name: 'Chess board at Starting position' })).toBeVisible();

  await page.getByRole('button', { name: 'Next move' }).click();
  await expect(page.getByRole('img', { name: 'Chess board at 1. e4' })).toBeVisible();

  // Export the position shown on the board as FEN and PNG.
  await page.getByRole('button', { name: /Export/ }).click();
  await expect(page.getByRole('button', { name: 'Download FEN' })).toBeVisible();
  const fenDownloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download FEN' }).click();
  const fenDownload = await fenDownloadPromise;
  expect(fenDownload.suggestedFilename()).toBe('testuser-vs-rival-move-1.fen');
  const fenPath = await fenDownload.path();
  expect(fenPath).not.toBeNull();
  const fenText = await readFile(fenPath ?? '', 'utf8');
  expect(fenText.trim()).toMatch(/^rnbqkbnr\/pppppppp\/8\/8\/4P3\/8\/PPPP1PPP\/RNBQKBNR b KQkq /);

  const pngDownloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download PNG' }).click();
  const pngDownload = await pngDownloadPromise;
  expect(pngDownload.suggestedFilename()).toBe('testuser-vs-rival-move-1.png');
  const pngPath = await pngDownload.path();
  expect(pngPath).not.toBeNull();
  const pngBytes = await readFile(pngPath ?? '');
  expect([...pngBytes.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  expect(pngBytes.length).toBeGreaterThan(1000);
  await expect(page.getByText('PNG downloaded.')).toBeVisible();

  const pgnDownloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download PGN' }).click();
  const pgnDownload = await pgnDownloadPromise;
  expect(pgnDownload.suggestedFilename()).toBe('testuser-vs-rival.pgn');
  const pgnPath = await pgnDownload.path();
  expect(pgnPath).not.toBeNull();
  const pgnText = await readFile(pgnPath ?? '', 'utf8');
  expect(pgnText).toContain('[White "testuser"]');
  expect(pgnText).toContain('1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0');
  await expect(page.getByText('PGN downloaded.')).toBeVisible();

  await page.getByRole('button', { name: 'Moves', exact: true }).click();
  await expect(page.getByRole('button', { name: 'e4' })).toHaveAttribute('aria-current', 'step');

  await page.getByRole('button', { name: 'Qxf7#' }).click();
  await expect(page.getByRole('img', { name: 'Chess board at 4. Qxf7#' })).toBeVisible();

  await page.getByRole('button', { name: 'Back to games' }).click();
  await expect(page).toHaveURL(/\/games$/);
  await expect(page.getByRole('link', { name: /vs\. rival/ })).toBeVisible();
});
