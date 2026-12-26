import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db, type GameEntity } from '../../db/database';
import { getAnalysis } from '../../db/analysisRepositories';
import { saveLichessUsername, saveUsername, upsertGames } from '../../db/repositories';
import { saveSettings } from '../../db/settingsRepositories';
import { GAME_DRAW, GAME_LOSS, GAME_WIN, USERNAME, makeRecord } from '../../test/fixtures/chesscom';
import { FakeEngine, NEUTRAL_EVALUATION } from '../../test/fixtures/analysis';
import { analyzeGame } from '../analysis/analyzeGame';
import { BatchAnalysisProvider } from '../analysis/BatchAnalysisProvider';
import type { EngineClient, EngineEvalRequest } from '../analysis/types';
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

// Several tests run the real local analysis pipeline over fake storage.
vi.setConfig({ testTimeout: 20_000 });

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

interface RenderGamesOptions {
  createEngine?: () => EngineClient;
  concurrency?: number;
}

function renderGames(options: RenderGamesOptions = {}) {
  return render(
    <MemoryRouter initialEntries={['/games']}>
      <BatchAnalysisProvider
        createEngine={options.createEngine}
        concurrency={options.concurrency ?? 1}
      >
        <GamesPage />
      </BatchAnalysisProvider>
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

  it('summarizes analyzed games and exposes active filter controls', async () => {
    const user = userEvent.setup();
    await saveUsername(USERNAME, db);
    await upsertGames([gameFrom(GAME_LOSS), gameFrom(GAME_WIN)], db);
    await analyzeGame({
      gameId: GAME_WIN.uuid!,
      engine: new FakeEngine(() => NEUTRAL_EVALUATION),
      depth: 12,
      db,
    });
    renderGames({ createEngine: () => new FakeEngine(() => NEUTRAL_EVALUATION) });

    expect(await screen.findByText('Analyzed · depth 12')).toBeInTheDocument();
    expect(screen.getByText(/1 analyzed/)).toBeInTheDocument();
    const toggle = screen.getByText('Filters').closest('button');
    expect(toggle).not.toBeNull();
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(toggle).toHaveAttribute('aria-controls', 'games-advanced-filters');
    expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument();

    await user.click(
      within(screen.getByRole('group', { name: 'Filter by result' })).getByRole('button', {
        name: 'Win',
      }),
    );
    await waitFor(() => {
      expect(screen.getByText('Showing 1 of 1 game')).toBeInTheDocument();
    });
    const activeToggle = screen.getByText('Filters · 1').closest('button');
    expect(activeToggle).not.toBeNull();
    expect(activeToggle).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(activeToggle!);
    expect(activeToggle).toHaveAttribute('aria-expanded', 'true');

    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    await waitFor(() => {
      expect(screen.getByText('Showing 1–2 of 2 games')).toBeInTheDocument();
    });
    expect(screen.getByText('Filters').closest('button')).toHaveAttribute('aria-expanded', 'false');
  });

  it('filters games by analyzed status', async () => {
    const user = userEvent.setup();
    await saveUsername(USERNAME, db);
    await upsertGames([gameFrom(GAME_LOSS), gameFrom(GAME_WIN)], db);
    await analyzeGame({
      gameId: GAME_WIN.uuid!,
      engine: new FakeEngine(() => NEUTRAL_EVALUATION),
      depth: 12,
      db,
    });
    renderGames({ createEngine: () => new FakeEngine(() => NEUTRAL_EVALUATION) });

    expect(await screen.findByText('Analyzed · depth 12')).toBeInTheDocument();
    const list = screen.getByRole('list', { name: 'Saved games' });
    expect(within(list).getByText('Not analyzed')).toBeInTheDocument();

    const group = screen.getByRole('group', { name: 'Filter by analysis' });
    await user.click(within(group).getByRole('button', { name: 'Analyzed' }));
    await waitFor(() => {
      expect(screen.getByText('Showing 1 of 1 game')).toBeInTheDocument();
    });
    expect(screen.getByRole('link', { name: /vs\. priyas/ })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /vs\. danielk/ })).not.toBeInTheDocument();
    expect(within(group).getByRole('button', { name: 'Analyzed' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    await user.click(within(group).getByRole('button', { name: 'Not analyzed' }));
    await waitFor(() => {
      expect(screen.getByText('Showing 1 of 1 game')).toBeInTheDocument();
    });
    expect(screen.getByRole('link', { name: /vs\. danielk/ })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /vs\. priyas/ })).not.toBeInTheDocument();

    await user.click(within(group).getByRole('button', { name: 'Analyzed' }));
    await user.type(screen.getByLabelText('Search'), 'no-such-opponent');
    expect(
      await screen.findByRole('heading', { name: 'No games match these filters' }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    await waitFor(() => {
      expect(screen.getByText('Showing 1–2 of 2 games')).toBeInTheDocument();
    });
    expect(within(group).getByRole('button', { name: 'All' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByLabelText('Search')).toHaveValue('');
    expect(screen.getByRole('link', { name: /vs\. priyas/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /vs\. danielk/ })).toBeInTheDocument();
  });

  it('selects games and analyzes them in a batch from the library', async () => {
    const user = userEvent.setup();
    await saveUsername(USERNAME, db);
    await upsertGames([gameFrom(GAME_LOSS), gameFrom(GAME_WIN)], db);
    const engine = new FakeEngine(() => NEUTRAL_EVALUATION);
    const createEngine = vi.fn(() => engine);
    renderGames({ createEngine });

    await screen.findByText('Showing 1–2 of 2 games');
    await user.click(screen.getByRole('button', { name: 'Batch analyze' }));
    expect(screen.getByRole('region', { name: 'Batch analysis' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Batch analyze' })).toBeInTheDocument();
    expect(screen.getAllByRole('checkbox')).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Analyze games' })).toBeDisabled();
    expect(screen.getByText('0 games selected')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Select this page' }));
    expect(screen.getByText('2 games selected')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: /Select game vs\. danielk/ })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: /Select game vs\. priyas/ })).toBeChecked();

    await user.click(screen.getByRole('button', { name: 'Clear selection' }));
    expect(screen.getByText('0 games selected')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Analyze games' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Select this page' }));

    await user.click(screen.getByRole('button', { name: 'Analyze 2 games' }));
    expect(
      await screen.findByRole('heading', { name: 'Batch analysis complete' }, { timeout: 15_000 }),
    ).toBeInTheDocument();
    expect(screen.getByText('Analyzed 2 of 2 games.')).toBeInTheDocument();
    expect(screen.getAllByText('Analyzed · depth 12')).toHaveLength(2);
    expect(createEngine).toHaveBeenCalledTimes(1);
    expect((await getAnalysis(GAME_LOSS.uuid!))?.status).toBe('done');
    expect((await getAnalysis(GAME_WIN.uuid!))?.status).toBe('done');

    await user.click(screen.getByRole('button', { name: 'Done' }));
    expect(screen.getByRole('heading', { name: 'Batch analyze' })).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: /Select game vs\. danielk/ })).toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Close batch' }));
    expect(screen.queryByRole('region', { name: 'Batch analysis' })).not.toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Batch analyze' })).toBeInTheDocument();
  });

  it('skips completed games and selects unanalyzed games for the chosen depth', async () => {
    const user = userEvent.setup();
    await saveUsername(USERNAME, db);
    await upsertGames([gameFrom(GAME_LOSS), gameFrom(GAME_WIN)], db);
    await analyzeGame({
      gameId: GAME_WIN.uuid!,
      engine: new FakeEngine(() => NEUTRAL_EVALUATION),
      depth: 12,
      db,
    });
    renderGames({ createEngine: () => new FakeEngine(() => NEUTRAL_EVALUATION) });

    expect(await screen.findByText('Analyzed · depth 12')).toBeInTheDocument();
    expect(
      within(screen.getByRole('list', { name: 'Saved games' })).getByText('Not analyzed'),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Batch analyze' }));

    const depthSelect = screen.getByLabelText('Analysis depth');
    expect(depthSelect).toHaveValue('12');
    expect(
      within(depthSelect)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['Quick · depth 12', 'Deep · depth 18']);

    await user.selectOptions(depthSelect, '18');
    expect(screen.getByRole('button', { name: 'Select unanalyzed (2)' })).toBeInTheDocument();
    await user.selectOptions(depthSelect, '12');
    await user.click(screen.getByRole('button', { name: 'Select unanalyzed (1)' }));
    expect(screen.getByText('1 game selected')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: /Select game vs\. danielk/ })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: /Select game vs\. priyas/ })).not.toBeChecked();
    expect(screen.getByRole('button', { name: 'Analyze 1 game' })).toBeEnabled();

    await user.click(screen.getByRole('button', { name: 'Select this page' }));
    expect(screen.getByText('2 games selected')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Analyze 2 games' }));
    expect(
      await screen.findByRole('heading', { name: 'Batch analysis complete' }, { timeout: 15_000 }),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Analyzed 1 of 2 games, skipped 1 already analyzed.'),
    ).toBeInTheDocument();
    expect((await getAnalysis(GAME_WIN.uuid!))?.status).toBe('done');
    expect((await getAnalysis(GAME_LOSS.uuid!))?.status).toBe('done');
  });

  it('uses the saved default depth and treats changed thresholds as unanalyzed', async () => {
    const user = userEvent.setup();
    await saveUsername(USERNAME, db);
    await upsertGames([gameFrom(GAME_LOSS), gameFrom(GAME_WIN)], db);
    await analyzeGame({
      gameId: GAME_WIN.uuid!,
      engine: new FakeEngine(() => NEUTRAL_EVALUATION),
      depth: 12,
      db,
    });
    await saveSettings(
      {
        analysisDepth: 18,
        thresholds: { excellent: 2, inaccuracy: 5, mistake: 15, miss: 20, blunder: 25 },
      },
      db,
    );
    renderGames({ createEngine: () => new FakeEngine(() => NEUTRAL_EVALUATION) });

    expect(await screen.findByText('Analyzed · depth 12')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Batch analyze' }));
    const depthSelect = screen.getByLabelText('Analysis depth');
    expect(depthSelect).toHaveValue('18');
    expect(screen.getByRole('button', { name: 'Select unanalyzed (2)' })).toBeInTheDocument();

    await user.selectOptions(depthSelect, '12');
    expect(screen.getByRole('button', { name: 'Select unanalyzed (2)' })).toBeInTheDocument();
  });

  it('continues the batch when one game fails and lists the failure', async () => {
    const user = userEvent.setup();
    await saveUsername(USERNAME, db);
    const broken: GameEntity = {
      ...gameFrom(GAME_DRAW),
      id: 'broken-pgn-game',
      pgn: '',
      endTime: 1767500000,
    };
    await upsertGames([gameFrom(GAME_LOSS), gameFrom(GAME_WIN), broken], db);
    renderGames({ createEngine: () => new FakeEngine(() => NEUTRAL_EVALUATION) });

    await screen.findByText('Showing 1–3 of 3 games');
    await user.click(screen.getByRole('button', { name: 'Batch analyze' }));
    await user.click(screen.getByRole('button', { name: 'Select this page' }));
    await user.click(screen.getByRole('button', { name: 'Analyze 3 games' }));

    expect(
      await screen.findByRole('heading', { name: 'Batch analysis complete' }, { timeout: 15_000 }),
    ).toBeInTheDocument();
    expect(screen.getByText('Analyzed 2 of 3 games, 1 failed.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Failed games' })).toBeInTheDocument();
    expect(screen.getByText('vs. marco — PGN is empty.')).toBeInTheDocument();
    expect(screen.getByText('Analysis failed')).toBeInTheDocument();
    expect(await getAnalysis(broken.id)).toMatchObject({
      status: 'failed',
      error: 'PGN is empty.',
    });
    expect((await getAnalysis(GAME_LOSS.uuid!))?.status).toBe('done');
    expect((await getAnalysis(GAME_WIN.uuid!))?.status).toBe('done');
  });

  it('keeps a batch running across page navigation and resumes its summary', async () => {
    const user = userEvent.setup();
    await saveUsername(USERNAME, db);
    await upsertGames([gameFrom(GAME_WIN)], db);
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const evaluate = vi.fn(async (request: EngineEvalRequest) => {
      await gate;
      return { ...NEUTRAL_EVALUATION, depth: request.depth };
    });
    const dispose = vi.fn();
    const engine: EngineClient = { evaluate, dispose };
    render(
      <MemoryRouter initialEntries={['/games']}>
        <BatchAnalysisProvider createEngine={() => engine} concurrency={1}>
          <Link to="/other">Go to other page</Link>
          <Link to="/games">Go to games</Link>
          <Routes>
            <Route path="/games" element={<GamesPage />} />
            <Route path="/other" element={<div>Other page marker</div>} />
          </Routes>
        </BatchAnalysisProvider>
      </MemoryRouter>,
    );

    await screen.findByText('Showing 1 of 1 game');
    await user.click(screen.getByRole('button', { name: 'Batch analyze' }));
    await user.click(screen.getByRole('button', { name: 'Select this page' }));
    await user.click(screen.getByRole('button', { name: 'Analyze 1 game' }));
    expect(await screen.findByRole('heading', { name: 'Analyzing batch…' })).toBeInTheDocument();
    await waitFor(() => expect(evaluate).toHaveBeenCalled());

    await user.click(screen.getByRole('link', { name: 'Go to other page' }));
    expect(screen.getByText('Other page marker')).toBeInTheDocument();
    expect(dispose).not.toHaveBeenCalled();

    release();
    await waitFor(async () => {
      expect((await getAnalysis(GAME_WIN.uuid!))?.status).toBe('done');
    });

    await user.click(screen.getByRole('link', { name: 'Go to games' }));
    expect(
      await screen.findByRole('heading', { name: 'Batch analysis complete' }, { timeout: 15_000 }),
    ).toBeInTheDocument();
    expect(screen.getByText('Analyzed 1 of 1 game.')).toBeInTheDocument();
  });

  it('shows an error state when the batch engine cannot start', async () => {
    const user = userEvent.setup();
    await saveUsername(USERNAME, db);
    await upsertGames([gameFrom(GAME_WIN)], db);
    renderGames({
      createEngine: () => {
        throw new Error('worker blocked');
      },
    });

    await screen.findByText('Showing 1 of 1 game');
    await user.click(screen.getByRole('button', { name: 'Batch analyze' }));
    await user.click(screen.getByRole('button', { name: 'Select this page' }));
    await user.click(screen.getByRole('button', { name: 'Analyze 1 game' }));

    expect(
      await screen.findByRole('heading', { name: 'Batch analysis failed' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('worker blocked');
    await user.click(screen.getByRole('button', { name: 'Done' }));
    expect(screen.getByRole('heading', { name: 'Batch analyze' })).toBeInTheDocument();
  });

  it('cancels a running batch and reports the interrupted summary', async () => {
    const user = userEvent.setup();
    await saveUsername(USERNAME, db);
    await upsertGames([gameFrom(GAME_WIN)], db);
    const evaluate = vi.fn(
      (request: EngineEvalRequest) =>
        new Promise<never>((_resolve, reject) => {
          const abort = () => reject(new DOMException('The operation was aborted.', 'AbortError'));
          if (request.signal?.aborted) {
            abort();
            return;
          }
          request.signal?.addEventListener('abort', abort, { once: true });
        }),
    );
    const engine: EngineClient = { evaluate, dispose: vi.fn() };
    renderGames({ createEngine: () => engine });

    await screen.findByText('Showing 1 of 1 game');
    await user.click(screen.getByRole('button', { name: 'Batch analyze' }));
    await user.click(screen.getByRole('button', { name: 'Select this page' }));
    await user.click(screen.getByRole('button', { name: 'Analyze 1 game' }));

    expect(await screen.findByRole('heading', { name: 'Analyzing batch…' })).toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: 'Cancel batch' }));

    expect(
      await screen.findByRole('heading', { name: 'Batch analysis stopped' }, { timeout: 15_000 }),
    ).toBeInTheDocument();
    expect(screen.getByText('Analyzed 0 of 1 game, 1 cancelled.')).toBeInTheDocument();
    expect(await getAnalysis(GAME_WIN.uuid!)).toMatchObject({ status: 'cancelled' });
  });
});
