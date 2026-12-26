import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db, type GameEntity } from '../../db/database';
import { upsertGames } from '../../db/repositories';
import { saveSettings } from '../../db/settingsRepositories';
import { GAME_DRAW, GAME_LOSS, GAME_WIN, USERNAME, makeRecord } from '../../test/fixtures/chesscom';
import { mapChesscomGame } from '../import/gameMapper';
import { GameDetailPage } from './GameDetailPage';

function gameFrom(record: Parameters<typeof mapChesscomGame>[0]): GameEntity {
  const mapped = mapChesscomGame(record, USERNAME, 1000);
  if (!mapped) throw new Error('fixture did not map');
  return mapped;
}

function renderDetail(id: string, search = '') {
  return render(
    <MemoryRouter initialEntries={[`/games/${encodeURIComponent(id)}${search}`]}>
      <Routes>
        <Route path="/games/:gameId" element={<GameDetailPage />} />
        <Route path="/games" element={<div>Games list marker</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

async function clearDb() {
  await Promise.all([
    db.games.clear(),
    db.profile.clear(),
    db.syncMonths.clear(),
    db.analyses.clear(),
    db.moveEvals.clear(),
    db.evalCache.clear(),
    db.puzzles.clear(),
    db.reviewEvents.clear(),
    db.settings.clear(),
  ]);
}

beforeEach(async () => {
  await clearDb();
});

afterEach(async () => {
  await clearDb();
});

describe('GameDetailPage', () => {
  it('shows a loading skeleton then loads the game viewer', async () => {
    await upsertGames([gameFrom(GAME_LOSS)], db);
    renderDetail('game-loss-1');

    expect(screen.getByRole('status')).toHaveTextContent('Loading game…');
    expect(
      await screen.findByRole('heading', { name: 'alexmorgan vs. danielk' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Game navigation' })).not.toBeInTheDocument();
  });

  it('navigates between games from the game page navigation bar', async () => {
    const user = userEvent.setup();
    const loss = gameFrom(GAME_LOSS);
    const win = gameFrom(GAME_WIN);
    const draw = gameFrom(GAME_DRAW);
    await upsertGames([loss, win, draw], db);
    renderDetail(win.id);

    expect(
      await screen.findByRole('heading', { name: 'alexmorgan vs. priyas' }),
    ).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: 'Game navigation' });
    expect(within(nav).getByText('Game 2 of 3')).toBeInTheDocument();
    const newer = within(nav).getByRole('button', { name: /Newer game: vs\. marco/ });
    expect(newer).toBeEnabled();
    expect(within(nav).getByRole('button', { name: /Older game: vs\. danielk/ })).toBeEnabled();

    await user.click(newer);
    expect(
      await screen.findByRole('heading', { name: 'marco vs. alexmorgan' }),
    ).toBeInTheDocument();
    const navAfter = screen.getByRole('navigation', { name: 'Game navigation' });
    expect(within(navAfter).getByText('Game 1 of 3')).toBeInTheDocument();
    expect(within(navAfter).getByRole('button', { name: 'Newer game' })).toBeDisabled();
    expect(within(navAfter).getByRole('button', { name: /Older game: vs\. priyas/ })).toBeEnabled();
  });

  it('shows a not-found state and returns to games', async () => {
    const user = userEvent.setup();
    renderDetail('missing-game');

    expect(await screen.findByRole('heading', { name: 'Game not found' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Back to games' }));
    expect(screen.getByText('Games list marker')).toBeInTheDocument();
  });

  it('loads games whose fallback id is a URL', async () => {
    const record = makeRecord({ uuid: undefined });
    const game = gameFrom(record);
    await upsertGames([game], db);
    renderDetail(game.id);

    expect(
      await screen.findByRole('heading', { name: 'alexmorgan vs. danielk' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Back to games' })).toBeInTheDocument();
  });

  it('uses saved analysis defaults for the review panel', async () => {
    await saveSettings({
      analysisDepth: 18,
      thresholds: { excellent: 2, inaccuracy: 6, mistake: 16, miss: 26, blunder: 36 },
    });
    await upsertGames([gameFrom(GAME_LOSS)], db);
    renderDetail('game-loss-1');

    const deep = await screen.findByRole('button', { name: 'Deep · depth 18' });
    expect(deep).toHaveAttribute('aria-pressed', 'true');
  });

  it('loads stored analysis and move evaluations with the game', async () => {
    const game = gameFrom(GAME_LOSS);
    await upsertGames([game], db);
    await db.analyses.put({
      gameId: game.id,
      depth: 12,
      thresholds: { excellent: 2, inaccuracy: 10, mistake: 20, miss: 25, blunder: 30 },
      status: 'done',
      totalMoves: 22,
      analyzedMoves: 22,
      accuracy: 88.5,
      averageCpLoss: 30,
      counts: {
        brilliant: 0,
        great: 0,
        tricky: 0,
        best: 20,
        excellent: 0,
        good: 2,
        book: 0,
        inaccuracy: 0,
        mistake: 0,
        miss: 0,
        blunder: 0,
      },
      error: null,
      createdAt: 1000,
      updatedAt: 2000,
      completedAt: 2000,
    });
    renderDetail(game.id);

    expect(await screen.findByText('Analyzed · depth 12')).toBeInTheDocument();
    expect(screen.getByText('88.5%')).toBeInTheDocument();
    expect(screen.getByText('Clean game — 0 mistakes')).toBeInTheDocument();
  });

  it('accepts a quick-analysis deep link without restarting an analyzed game', async () => {
    const game = gameFrom(GAME_LOSS);
    await upsertGames([game], db);
    await db.analyses.put({
      gameId: game.id,
      depth: 12,
      thresholds: { excellent: 2, inaccuracy: 10, mistake: 20, miss: 25, blunder: 30 },
      status: 'done',
      totalMoves: 22,
      analyzedMoves: 22,
      accuracy: 88.5,
      averageCpLoss: 30,
      counts: {
        brilliant: 0,
        great: 0,
        tricky: 0,
        best: 20,
        excellent: 0,
        good: 2,
        book: 0,
        inaccuracy: 0,
        mistake: 0,
        miss: 0,
        blunder: 0,
      },
      error: null,
      createdAt: 1000,
      updatedAt: 2000,
      completedAt: 2000,
    });
    renderDetail(game.id, '?analyze=quick');

    expect(await screen.findByText('Analyzed · depth 12')).toBeInTheDocument();
    expect(screen.queryByText('Analyzing game…')).not.toBeInTheDocument();
  });
});
