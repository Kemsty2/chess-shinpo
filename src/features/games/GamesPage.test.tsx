import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db, type GameEntity } from '../../db/database';
import { saveLichessUsername, saveUsername, upsertGames } from '../../db/repositories';
import { GAME_DRAW, GAME_LOSS, GAME_WIN, USERNAME, makeRecord } from '../../test/fixtures/chesscom';
import { ChesscomApiError } from '../import/chesscom';
import { mapChesscomGame } from '../import/gameMapper';
import { syncChesscomGames, type SyncResult } from '../import/sync';
import { formatGameDate } from './format';
import { GamesPage } from './GamesPage';

vi.mock('../import/sync', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../import/sync')>();
  return { ...actual, syncChesscomGames: vi.fn() };
});

const mockSync = vi.mocked(syncChesscomGames);

function gameFrom(record: Parameters<typeof mapChesscomGame>[0]): GameEntity {
  const mapped = mapChesscomGame(record, USERNAME, 1000);
  if (!mapped) throw new Error('fixture did not map');
  return mapped;
}

function localDateString(unixSeconds: number): string {
  const date = new Date(unixSeconds * 1000);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function renderGames() {
  return render(
    <MemoryRouter initialEntries={['/games']}>
      <GamesPage />
    </MemoryRouter>,
  );
}

async function clearDb() {
  await db.transaction('rw', db.games, db.profile, db.syncMonths, db.analyses, async () => {
    await db.games.clear();
    await db.profile.clear();
    await db.syncMonths.clear();
    await db.analyses.clear();
  });
}

beforeEach(async () => {
  mockSync.mockReset();
  await clearDb();
});

afterEach(async () => {
  await clearDb();
});

describe('GamesPage', () => {
  it('shows import sources and an empty library when nothing is saved', async () => {
    renderGames();
    expect(
      screen.getAllByRole('status').some((node) => node.textContent?.includes('Loading library…')),
    ).toBe(true);
    expect(await screen.findByLabelText('Chess.com username')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sync games' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Lichess' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'PGN file' })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Saved games' })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'No games yet' })).toBeInTheDocument();
    expect(
      screen.getByText(
        'Import games from chess.com, Lichess or a PGN file above to see them here. Chess.com and Lichess syncs only import public standard games that involve you; PGN imports keep every standard game in the file.',
      ),
    ).toBeInTheDocument();
  });

  it('collapses the import panel for an existing library and reopens it', async () => {
    const user = userEvent.setup();
    await saveUsername(USERNAME, db);
    await upsertGames([gameFrom(GAME_LOSS)], db);
    renderGames();

    const open = await screen.findByRole('button', { name: 'Import or sync games' });
    expect(screen.queryByLabelText('Chess.com username')).not.toBeInTheDocument();

    await user.click(open);
    expect(screen.getByLabelText('Chess.com username')).toBeInTheDocument();
  });

  it('collapses the import panel after an import error', async () => {
    const user = userEvent.setup();
    await saveUsername(USERNAME, db);
    await upsertGames([gameFrom(GAME_LOSS)], db);
    mockSync.mockRejectedValueOnce(new ChesscomApiError('network', 'Could not reach chess.com.'));
    renderGames();

    await user.click(await screen.findByRole('button', { name: 'Import or sync games' }));
    await user.click(screen.getByRole('button', { name: 'Sync games' }));
    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't reach chess.com");

    await user.click(screen.getByRole('button', { name: 'View library' }));
    expect(await screen.findByRole('button', { name: 'Import or sync games' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Chess.com username')).not.toBeInTheDocument();
  });

  it('collapses the import panel after an empty sync result', async () => {
    const user = userEvent.setup();
    await saveUsername(USERNAME, db);
    await upsertGames([gameFrom(GAME_LOSS)], db);
    const emptyResult: SyncResult = {
      username: USERNAME,
      monthsFetched: 1,
      monthsSkipped: 0,
      savedGames: 0,
      skippedGames: 2,
      totalGames: 1,
    };
    mockSync.mockResolvedValueOnce(emptyResult);
    renderGames();

    await user.click(await screen.findByRole('button', { name: 'Import or sync games' }));
    await user.click(screen.getByRole('button', { name: 'Sync games' }));
    expect(
      await screen.findByText(
        'No standard chess.com games found for alexmorgan in this range. Try a wider range or add a PGN file.',
      ),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'View library' }));
    expect(await screen.findByRole('button', { name: 'Import or sync games' })).toBeInTheDocument();
  });

  it('lists games imported from chess.com, Lichess and PGN files together', async () => {
    await saveUsername(USERNAME, db);
    await saveLichessUsername('thibault', db);
    const chesscom = gameFrom(GAME_LOSS);
    const lichess: GameEntity = {
      ...gameFrom(GAME_WIN),
      id: 'lichess:abc12345',
      username: 'thibault',
      source: 'lichess',
      endTime: 1767500000,
    };
    const pgn: GameEntity = {
      ...gameFrom(GAME_DRAW),
      id: 'pgn:abcdef0123456789',
      username: 'pgn',
      source: 'pgn',
      endTime: 1767000000,
    };
    await upsertGames([chesscom, lichess, pgn], db);
    renderGames();

    const links = await screen.findAllByRole('link');
    expect(links).toHaveLength(3);
    expect(
      screen.getByText(
        'Your imported games for @alexmorgan & @thibault. Open any game to replay it move by move.',
      ),
    ).toBeInTheDocument();
  });

  it('shows an empty library state when a profile exists without games', async () => {
    await saveUsername(USERNAME, db);
    renderGames();

    expect(await screen.findByRole('heading', { name: 'No games yet' })).toBeInTheDocument();
    expect(screen.getByText('0 games shown')).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Filter by time control' })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Per page')).not.toBeInTheDocument();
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
    expect(screen.getByText('Showing 1–3 of 3 games')).toBeInTheDocument();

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
    await screen.findByText('Showing 1–4 of 4 games');

    const resultGroup = screen.getByRole('group', { name: 'Filter by result' });
    await user.click(within(resultGroup).getByRole('button', { name: 'Win' }));
    await waitFor(() => {
      expect(screen.getByText('Showing 1–2 of 2 games')).toBeInTheDocument();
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
      expect(screen.getByText('Showing 1–4 of 4 games')).toBeInTheDocument();
    });
    expect(screen.getAllByRole('link')).toHaveLength(4);
    const freshTimeGroup = screen.getByRole('group', { name: 'Filter by time control' });
    expect(within(freshTimeGroup).getByRole('button', { name: 'All' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    await user.click(within(freshTimeGroup).getByRole('button', { name: 'Rapid' }));
    await waitFor(() => {
      expect(screen.getByText('Showing 1–2 of 2 games')).toBeInTheDocument();
    });
    expect(screen.getByRole('link', { name: /vs\. casualname/ })).toBeInTheDocument();
    expect(screen.getByText('White · Casual')).toBeInTheDocument();
  });

  it('paginates the library and resets to page one when filters change', async () => {
    const user = userEvent.setup();
    await saveUsername(USERNAME, db);
    const games = Array.from({ length: 12 }, (_, index) =>
      gameFrom(
        makeRecord({
          uuid: `page-game-${index}`,
          url: `https://www.chess.com/game/live/${2000 + index}`,
          pgn: GAME_WIN.pgn,
          end_time: 1767312000 + index * 100,
          time_class: 'rapid',
          eco: 'https://www.chess.com/openings/Kings-Pawn-Opening',
          white: { username: 'alexmorgan', rating: 1200, result: 'win' },
          black: { username: `opponent${index}`, rating: 1200, result: 'resigned' },
        }),
      ),
    );
    await upsertGames(games, db);
    renderGames();

    expect(await screen.findByText('Showing 1–10 of 12 games')).toBeInTheDocument();
    const list = screen.getByRole('list', { name: 'Saved games' });
    expect(within(list).getAllByRole('link')).toHaveLength(10);
    expect(within(list).getAllByRole('link')[0]).toHaveAccessibleName(/vs\. opponent11/);
    expect(within(list).getAllByRole('link')[9]).toHaveAccessibleName(/vs\. opponent2/);

    const pagination = screen.getByRole('navigation', { name: 'Saved games pages' });
    expect(within(pagination).getByRole('button', { name: 'Previous page' })).toBeDisabled();
    expect(within(pagination).getByRole('button', { name: 'Page 1' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(within(pagination).getByText('Page 1 of 2')).toBeInTheDocument();

    await user.click(within(pagination).getByRole('button', { name: 'Next page' }));
    await waitFor(() => {
      expect(screen.getByText('Showing 11–12 of 12 games')).toBeInTheDocument();
    });
    const pageTwoLinks = within(screen.getByRole('list', { name: 'Saved games' })).getAllByRole(
      'link',
    );
    expect(pageTwoLinks).toHaveLength(2);
    expect(pageTwoLinks[0]).toHaveAccessibleName(/vs\. opponent1/);
    expect(pageTwoLinks[1]).toHaveAccessibleName(/vs\. opponent0/);
    expect(
      within(screen.getByRole('navigation', { name: 'Saved games pages' })).getByRole('button', {
        name: 'Page 2',
      }),
    ).toHaveAttribute('aria-current', 'page');
    expect(
      within(screen.getByRole('navigation', { name: 'Saved games pages' })).getByRole('button', {
        name: 'Next page',
      }),
    ).toBeDisabled();

    // Searching resets to page one even though all games still match.
    await user.type(screen.getByLabelText('Search'), 'opponent');
    await waitFor(() => {
      expect(screen.getByText('Showing 1–10 of 12 games')).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: 'Page 1' })).toHaveAttribute('aria-current', 'page');

    await user.click(screen.getByRole('button', { name: 'Next page' }));
    await waitFor(() => {
      expect(screen.getByText('Showing 11–12 of 12 games')).toBeInTheDocument();
    });

    // Choosing a filter returns to page one.
    await user.click(
      within(screen.getByRole('group', { name: 'Filter by result' })).getByRole('button', {
        name: 'Win',
      }),
    );
    await waitFor(() => {
      expect(screen.getByText('Showing 1–10 of 12 games')).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: 'Page 1' })).toHaveAttribute('aria-current', 'page');

    await user.click(screen.getByRole('button', { name: 'Page 2' }));
    await waitFor(() => {
      expect(screen.getByText('Showing 11–12 of 12 games')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Previous page' }));
    await waitFor(() => {
      expect(screen.getByText('Showing 1–10 of 12 games')).toBeInTheDocument();
    });
  });

  it('changes the page size, hides pagination for one page and resets to page one', async () => {
    const user = userEvent.setup();
    await saveUsername(USERNAME, db);
    const games = Array.from({ length: 12 }, (_, index) =>
      gameFrom(
        makeRecord({
          uuid: `size-game-${index}`,
          url: `https://www.chess.com/game/live/${3000 + index}`,
          pgn: GAME_WIN.pgn,
          end_time: 1767312000 + index * 100,
          time_class: 'rapid',
          eco: 'https://www.chess.com/openings/Kings-Pawn-Opening',
          white: { username: 'alexmorgan', rating: 1200, result: 'win' },
          black: { username: `player${index}`, rating: 1200, result: 'resigned' },
        }),
      ),
    );
    await upsertGames(games, db);
    renderGames();

    expect(await screen.findByText('Showing 1–10 of 12 games')).toBeInTheDocument();
    const pageSizeSelect = screen.getByLabelText('Per page');
    expect(pageSizeSelect).toHaveValue('10');
    expect(
      within(pageSizeSelect)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['10', '25', '50', '100']);

    await user.click(screen.getByRole('button', { name: 'Next page' }));
    await waitFor(() => {
      expect(screen.getByText('Showing 11–12 of 12 games')).toBeInTheDocument();
    });

    await user.selectOptions(pageSizeSelect, '25');
    await waitFor(() => {
      expect(screen.getByText('Showing 1–12 of 12 games')).toBeInTheDocument();
    });
    expect(screen.queryByRole('navigation', { name: 'Saved games pages' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('link')).toHaveLength(12);

    await user.selectOptions(pageSizeSelect, '50');
    expect(screen.getByText('Showing 1–12 of 12 games')).toBeInTheDocument();
    expect(pageSizeSelect).toHaveValue('50');

    await user.selectOptions(pageSizeSelect, '10');
    await waitFor(() => {
      expect(screen.getByText('Showing 1–10 of 12 games')).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: 'Page 1' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('navigation', { name: 'Saved games pages' })).toBeInTheDocument();
  });

  it('searches games and filters by date range, and clears all filters', async () => {
    const user = userEvent.setup();
    await saveUsername(USERNAME, db);
    await upsertGames([gameFrom(GAME_LOSS), gameFrom(GAME_WIN), gameFrom(GAME_DRAW)], db);
    renderGames();

    expect(await screen.findByText('Showing 1–3 of 3 games')).toBeInTheDocument();
    const searchInput = screen.getByLabelText('Search');

    await user.type(searchInput, 'italian');
    await waitFor(() => {
      expect(screen.getByText('Showing 1 of 1 game')).toBeInTheDocument();
    });
    expect(screen.getByRole('link', { name: /vs\. danielk/ })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /vs\. marco/ })).not.toBeInTheDocument();

    await user.clear(searchInput);
    await user.type(searchInput, 'marco');
    await waitFor(() => {
      expect(screen.getByRole('link', { name: /vs\. marco/ })).toBeInTheDocument();
    });
    expect(screen.queryByRole('link', { name: /vs\. danielk/ })).not.toBeInTheDocument();

    await user.clear(searchInput);
    await user.type(searchInput, 'C20');
    await waitFor(() => {
      expect(screen.getByRole('link', { name: /vs\. priyas/ })).toBeInTheDocument();
    });
    expect(screen.queryByRole('link', { name: /vs\. marco/ })).not.toBeInTheDocument();

    await user.clear(searchInput);
    await user.type(searchInput, 'no-such-opponent');
    expect(
      await screen.findByRole('heading', { name: 'No games match these filters' }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    await waitFor(() => {
      expect(screen.getByText('Showing 1–3 of 3 games')).toBeInTheDocument();
    });
    expect(searchInput).toHaveValue('');
    expect(screen.getAllByRole('link')).toHaveLength(3);

    const fromInput = screen.getByLabelText('From');
    const toInput = screen.getByLabelText('To');
    const lossDay = localDateString(GAME_LOSS.end_time!);

    fireEvent.change(fromInput, { target: { value: lossDay } });
    fireEvent.change(toInput, { target: { value: lossDay } });
    await waitFor(() => {
      expect(screen.getByText('Showing 1 of 1 game')).toBeInTheDocument();
    });
    expect(screen.getByRole('link', { name: /vs\. danielk/ })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /vs\. priyas/ })).not.toBeInTheDocument();

    fireEvent.change(fromInput, { target: { value: localDateString(GAME_DRAW.end_time!) } });
    fireEvent.change(toInput, { target: { value: lossDay } });
    expect(
      await screen.findByRole('heading', { name: 'No games match these filters' }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    await waitFor(() => {
      expect(screen.getByText('Showing 1–3 of 3 games')).toBeInTheDocument();
    });
    expect(fromInput).toHaveValue('');
    expect(toInput).toHaveValue('');
    expect(screen.getAllByRole('link')).toHaveLength(3);
  });
});
