import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db, type GameEntity } from '../../db/database';
import { upsertGames } from '../../db/repositories';
import { GAME_LOSS, USERNAME, makeRecord } from '../../test/fixtures/chesscom';
import { mapChesscomGame } from '../import/gameMapper';
import { GameDetailPage } from './GameDetailPage';

function gameFrom(record: Parameters<typeof mapChesscomGame>[0]): GameEntity {
  const mapped = mapChesscomGame(record, USERNAME, 1000);
  if (!mapped) throw new Error('fixture did not map');
  return mapped;
}

function renderDetail(id: string) {
  return render(
    <MemoryRouter initialEntries={[`/games/${encodeURIComponent(id)}`]}>
      <Routes>
        <Route path="/games/:gameId" element={<GameDetailPage />} />
        <Route path="/games" element={<div>Games list marker</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

async function clearDb() {
  await db.transaction('rw', db.games, db.profile, db.syncMonths, async () => {
    await db.games.clear();
    await db.profile.clear();
    await db.syncMonths.clear();
  });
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
});
