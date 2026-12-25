import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db, type GameEntity } from '../../db/database';
import { saveUsername, upsertGames } from '../../db/repositories';
import { GAME_DRAW, GAME_LOSS, GAME_WIN, USERNAME, makeRecord } from '../../test/fixtures/chesscom';
import { mapChesscomGame } from '../import/gameMapper';
import { formatGameDate } from './format';
import { GamesPage } from './GamesPage';

function gameFrom(record: Parameters<typeof mapChesscomGame>[0]): GameEntity {
  const mapped = mapChesscomGame(record, USERNAME, 1000);
  if (!mapped) throw new Error('fixture did not map');
  return mapped;
}

function renderGames() {
  return render(
    <MemoryRouter initialEntries={['/games']}>
      <GamesPage />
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

describe('GamesPage', () => {
  it('shows loading then onboarding when no username is saved', async () => {
    renderGames();
    expect(screen.getByRole('status')).toHaveTextContent('Loading library…');
    expect(await screen.findByLabelText('Chess.com username')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sync games' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Saved games' })).not.toBeInTheDocument();
  });

  it('shows an empty library state when a profile exists without games', async () => {
    await saveUsername(USERNAME, db);
    renderGames();

    expect(await screen.findByRole('heading', { name: 'No games yet' })).toBeInTheDocument();
    expect(screen.getByText('0 games shown')).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Filter by time control' })).not.toBeInTheDocument();
    expect(screen.queryByText(/Last synced/)).not.toBeInTheDocument();
  });

  it('lists saved games newest first with metadata', async () => {
    await saveUsername(USERNAME, db);
    await upsertGames([gameFrom(GAME_LOSS), gameFrom(GAME_WIN), gameFrom(GAME_DRAW)], db);
    renderGames();

    const links = await screen.findAllByRole('link');
    expect(links).toHaveLength(3);
    expect(links[0]).toHaveAccessibleName(/vs\. marco/);
    expect(links[1]).toHaveAccessibleName(/vs\. priyas/);
    expect(links[2]).toHaveAccessibleName(/vs\. danielk/);
    expect(screen.getByText('3 games shown')).toBeInTheDocument();

    const loss = links[2]!;
    expect(loss).toHaveAttribute('href', '/games/game-loss-1');
    expect(within(loss).getByText('vs. danielk')).toBeInTheDocument();
    expect(within(loss).getByText('(1320)')).toBeInTheDocument();
    expect(
      within(loss).getByText('Italian Game Giuoco Piano · Blitz · 10 min'),
    ).toBeInTheDocument();
    expect(within(loss).getByText(formatGameDate(GAME_LOSS.end_time!))).toBeInTheDocument();
    expect(within(loss).getByText('White · Rated')).toBeInTheDocument();
    expect(within(loss).getByLabelText('Result: Loss')).toHaveTextContent('L');
    expect(within(links[0]!).getByLabelText('Result: Draw')).toHaveTextContent('D');
    expect(within(links[1]!).getByLabelText('Result: Win')).toHaveTextContent('W');
  });

  it('filters games by result and time control, and clears filters', async () => {
    const user = userEvent.setup();
    await saveUsername(USERNAME, db);
    await upsertGames(
      [
        gameFrom(GAME_LOSS),
        gameFrom(GAME_WIN),
        gameFrom(GAME_DRAW),
        gameFrom(
          makeRecord({
            uuid: 'casual-rapid-win',
            pgn: GAME_WIN.pgn,
            end_time: 1767484800,
            time_class: 'rapid',
            rated: false,
            white: { username: 'alexmorgan', result: 'win' },
            black: { username: 'casualname', result: 'resigned' },
          }),
        ),
      ],
      db,
    );
    renderGames();
    await screen.findByText('4 games shown');

    const resultGroup = screen.getByRole('group', { name: 'Filter by result' });
    await user.click(within(resultGroup).getByRole('button', { name: 'Win' }));
    await waitFor(() => {
      expect(screen.getByText('2 games shown')).toBeInTheDocument();
    });
    expect(within(resultGroup).getByRole('button', { name: 'Win' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.queryByRole('link', { name: /vs\. marco/ })).not.toBeInTheDocument();

    const timeGroup = screen.getByRole('group', { name: 'Filter by time control' });
    await user.click(within(timeGroup).getByRole('button', { name: 'Blitz' }));
    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'No games match these filters' }),
      ).toBeInTheDocument();
    });
    expect(screen.getByText('0 games shown')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    await waitFor(() => {
      expect(screen.getByText('4 games shown')).toBeInTheDocument();
    });
    expect(screen.getAllByRole('link')).toHaveLength(4);
    const freshTimeGroup = screen.getByRole('group', { name: 'Filter by time control' });
    expect(within(freshTimeGroup).getByRole('button', { name: 'All' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    await user.click(within(freshTimeGroup).getByRole('button', { name: 'Rapid' }));
    await waitFor(() => {
      expect(screen.getByText('2 games shown')).toBeInTheDocument();
    });
    expect(screen.getByRole('link', { name: /vs\. casualname/ })).toBeInTheDocument();
    expect(screen.getByText('White · Casual')).toBeInTheDocument();
  });
});
