import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../db/database';
import { saveUsername } from '../db/repositories';
import { GAME_DRAW, GAME_LOSS, GAME_WIN, SCHOLARS_PGN } from '../test/fixtures/chesscom';
import {
  makeAnalysis,
  makeGame,
  makeMove,
  makePuzzle,
  makePuzzleEvent,
} from '../test/fixtures/puzzles';
import { ChesscomApiError } from '../features/import/chesscom';
import { SyncInterruptedError, syncChesscomGames, type SyncResult } from '../features/import/sync';
import { HomePage } from './HomePage';

vi.mock('../features/import/sync', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../features/import/sync')>();
  return { ...actual, syncChesscomGames: vi.fn() };
});

const mockSync = vi.mocked(syncChesscomGames);

function syncResult(overrides: Partial<SyncResult> = {}): SyncResult {
  return {
    username: 'alexmorgan',
    monthsFetched: 1,
    monthsSkipped: 0,
    savedGames: 1,
    skippedGames: 0,
    totalGames: 1,
    ...overrides,
  };
}

async function clearDb() {
  await db.transaction(
    'rw',
    [db.games, db.analyses, db.moveEvals, db.puzzles, db.reviewEvents, db.profile, db.syncMonths],
    async () => {
      await db.games.clear();
      await db.analyses.clear();
      await db.moveEvals.clear();
      await db.puzzles.clear();
      await db.reviewEvents.clear();
      await db.profile.clear();
      await db.syncMonths.clear();
    },
  );
}

function renderHome() {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/games" element={<div>Games marker</div>} />
        <Route path="/games/:gameId" element={<div>Game detail marker</div>} />
        <Route path="/puzzles" element={<div>Puzzles marker</div>} />
        <Route path="/lessons" element={<div>Lessons marker</div>} />
        <Route path="/lessons/:theme" element={<div>Lesson detail marker</div>} />
        <Route path="/progress" element={<div>Progress marker</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(async () => {
  mockSync.mockReset();
  await clearDb();
});

afterEach(async () => {
  await clearDb();
});

describe('HomePage', () => {
  it('guides a new user with the onboarding hero and how it works steps', async () => {
    renderHome();
    expect(screen.getByRole('heading', { name: 'Welcome to Chess Shinpo' })).toBeInTheDocument();
    expect(
      await screen.findByRole('heading', { name: 'Turn your last game into your next lesson.' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'How it works' })).toBeInTheDocument();
    expect(screen.getByText(/Connect chess.com or Lichess/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Import your games' })).toBeInTheDocument();
    expect(screen.getByLabelText('Chess.com username')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Chess.com' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Lichess' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'PGN file' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /theme lessons/ })).not.toBeInTheDocument();
    expect(screen.getByLabelText('Chess.com username')).not.toHaveFocus();
    expect(
      screen.getByRole('heading', { name: 'Everything you need to improve' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Own-game puzzles')).toBeInTheDocument();
    expect(screen.getByText('Theme lessons')).toBeInTheDocument();
    expect(screen.queryByText('Build progress')).not.toBeInTheDocument();
    expect(screen.queryByText('of 7 phases')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Import & replay' })).not.toBeInTheDocument();
    expect(screen.queryByText("Today's review")).not.toBeInTheDocument();
  });

  it('shows due review, weakest theme and solved copy when puzzles exist', async () => {
    const user = userEvent.setup();
    await db.puzzles.bulkPut([
      makePuzzle({
        id: 'due',
        theme: 'missed_capture',
        themes: ['missed_capture'],
        winPercentDrop: 40,
        dueAt: Date.now() - 1000,
      }),
      makePuzzle({
        id: 'later',
        theme: 'positional',
        themes: ['positional'],
        winPercentDrop: 10,
        dueAt: Date.now() + 100_000,
      }),
    ]);
    await db.reviewEvents.add(
      makePuzzleEvent({ id: undefined, puzzleId: 'due', result: 'solved', reviewedAt: Date.now() }),
    );
    renderHome();

    expect(await screen.findByRole('heading', { name: '1 puzzle due' })).toBeInTheDocument();
    expect(
      screen.getByText('Weakest theme: Missed capture · 40% average loss.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Solved 1 of 1 review attempt.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Start due review' }));
    expect(screen.getByText('Puzzles marker')).toBeInTheDocument();
  });

  it('shows a caught-up state when puzzles exist but none are due', async () => {
    const user = userEvent.setup();
    await db.puzzles.put(makePuzzle({ id: 'later', dueAt: Date.now() + 100_000 }));
    renderHome();

    expect(await screen.findByRole('heading', { name: "You're caught up" })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Open puzzles' }));
    expect(screen.getByText('Puzzles marker')).toBeInTheDocument();
  });

  it('shows a meaningful dashboard for a library with analyzed games', async () => {
    const user = userEvent.setup();
    await saveUsername('alexmorgan');
    const older = makeGame(GAME_WIN, 1000);
    const latest = makeGame(GAME_DRAW, 1001);
    const oldest = makeGame(GAME_LOSS, 1002);
    await db.games.bulkPut([older, latest, oldest]);
    await db.analyses.bulkPut([
      makeAnalysis({ gameId: older.id, accuracy: 78, completedAt: 2000, updatedAt: 2000 }),
      makeAnalysis({
        gameId: latest.id,
        accuracy: 84.5,
        completedAt: 3000,
        updatedAt: 3000,
        counts: {
          brilliant: 0,
          great: 0,
          tricky: 0,
          best: 20,
          excellent: 0,
          good: 5,
          book: 0,
          inaccuracy: 1,
          mistake: 1,
          miss: 0,
          blunder: 1,
        },
      }),
    ]);
    renderHome();

    expect(
      await screen.findByRole('heading', { name: 'Welcome back, @alexmorgan' }),
    ).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'vs. marco' })).toBeInTheDocument();
    const lastGame = screen.getByRole('region', { name: 'Last game' });
    expect(within(lastGame).getByText('84.5%')).toBeInTheDocument();
    expect(within(lastGame).getByText('+6.5 vs previous analyzed game')).toBeInTheDocument();
    expect(
      within(lastGame).getByText('1 inaccuracy · 1 mistake · 0 misses · 1 blunder'),
    ).toBeInTheDocument();
    expect(
      within(lastGame).getByRole('img', { name: 'Accuracy trend across last 2 analyzed games' }),
    ).toBeInTheDocument();

    const recentList = screen.getByRole('list', { name: 'Recent games' });
    expect(within(recentList).getAllByRole('link')).toHaveLength(3);
    expect(within(recentList).getByRole('link', { name: /vs\. marco/ })).toHaveAttribute(
      'href',
      '/games/game-draw-3',
    );
    expect(within(recentList).getByText('vs. priyas')).toBeInTheDocument();
    expect(within(recentList).getByText('78.0%')).toBeInTheDocument();
    expect(within(recentList).getByText('Not analyzed')).toBeInTheDocument();
    expect(screen.getByText('2 of 3 games analyzed')).toBeInTheDocument();

    const stats = screen.getByRole('group', { name: 'Study stats' });
    expect(within(stats).getByText('Accuracy')).toBeInTheDocument();
    expect(within(stats).getByText('Average of last 2 games')).toBeInTheDocument();
    expect(within(stats).getByText('Blunder rate')).toBeInTheDocument();
    expect(within(stats).getByText('Puzzles solved')).toBeInTheDocument();
    expect(within(stats).getByText('Streak')).toBeInTheDocument();

    expect(screen.getByRole('img', { name: 'Accuracy trend across 2 games' })).toBeInTheDocument();
    const quick = screen.getByRole('navigation', { name: 'Quick actions' });
    expect(within(quick).getByRole('link', { name: /Game review/ })).toHaveAttribute(
      'href',
      '/games/game-draw-3',
    );
    expect(within(quick).getByRole('link', { name: /Puzzles/ })).toHaveAttribute(
      'href',
      '/puzzles',
    );
    expect(within(quick).getByRole('link', { name: /Lessons/ })).toHaveAttribute(
      'href',
      '/lessons',
    );
    expect(within(quick).getByRole('link', { name: /Progress/ })).toHaveAttribute(
      'href',
      '/progress',
    );
    expect(screen.getByRole('list', { name: 'Latest activity' })).toHaveTextContent(
      'Analyzed marco vs. alexmorgan',
    );

    expect(screen.getByRole('heading', { name: 'No puzzles yet' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Protect your local library' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Review last game' }));
    expect(await screen.findByText('Game detail marker')).toBeInTheDocument();
  });

  it('invites the user to analyze a game when the last game has no analysis', async () => {
    const user = userEvent.setup();
    await saveUsername('alexmorgan');
    const game = makeGame(GAME_LOSS, 1000);
    await db.games.put(game);
    renderHome();

    expect(await screen.findByRole('heading', { name: 'vs. danielk' })).toBeInTheDocument();
    expect(
      screen.getByText(
        'Not analyzed yet. Run Stockfish locally to find the moments that decided this game.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Analyze next game' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Analyze last game' }));
    expect(await screen.findByText('Game detail marker')).toBeInTheDocument();
  });

  it('surfaces failed, paused and analyzed-without-score recent games', async () => {
    const user = userEvent.setup();
    await saveUsername('alexmorgan');
    const latest = makeGame(GAME_DRAW, 1000);
    const middle = makeGame(GAME_WIN, 1001);
    const oldest = makeGame(GAME_LOSS, 1002);
    await db.games.bulkPut([latest, middle, oldest]);
    await db.analyses.bulkPut([
      makeAnalysis({ gameId: latest.id, status: 'failed', accuracy: null, completedAt: null }),
      makeAnalysis({ gameId: middle.id, status: 'cancelled', accuracy: null, completedAt: null }),
      makeAnalysis({ gameId: oldest.id, status: 'done', accuracy: null, completedAt: 2000 }),
    ]);
    renderHome();

    const recentList = await screen.findByRole('list', { name: 'Recent games' });
    expect(within(recentList).getByText('Analysis failed')).toBeInTheDocument();
    expect(within(recentList).getByText('Paused')).toBeInTheDocument();
    expect(within(recentList).getByText('Analyzed')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Analyze last game' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'All games' }));
    expect(screen.getByText('Games marker')).toBeInTheDocument();
  });

  it('keeps first-run onboarding when a profile has no games yet', async () => {
    await saveUsername('alexmorgan');
    renderHome();

    expect(
      await screen.findByRole('heading', { name: 'Welcome to Chess Shinpo' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: 'Welcome back, @alexmorgan' }),
    ).not.toBeInTheDocument();
    expect(
      await screen.findByRole('heading', { name: 'Your library is ready for its first game.' }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Chess.com username')).toHaveValue('alexmorgan');
    expect(screen.getByRole('button', { name: 'Sync games' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Go to games' })).not.toBeInTheDocument();
  });

  it('explains when a completed sync found no public standard games', async () => {
    await db.profile.put({
      id: 'local',
      chesscomUsername: 'alexmorgan',
      lastSyncedAt: 1767225600000,
      updatedAt: 1,
    });
    renderHome();

    expect(
      await screen.findByText(
        'No public standard games were found for @alexmorgan yet. Try a wider range or another import source below.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Check the spelling/)).not.toBeInTheDocument();
  });

  it('names only the synced Lichess handle in the empty notice', async () => {
    await db.profile.put({
      id: 'local',
      chesscomUsername: '',
      lichessUsername: 'thibault',
      lastSyncedAt: null,
      lichessLastSyncedAt: 1767225600000,
      updatedAt: 1,
    });
    renderHome();

    expect(
      await screen.findByText(
        'No public standard games were found for @thibault yet. Try a wider range or another import source below.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/@alexmorgan/)).not.toBeInTheDocument();
  });

  it('keeps onboarding mounted with a retry after a partial sync failure', async () => {
    const user = userEvent.setup();
    mockSync.mockImplementationOnce(async () => {
      await saveUsername('alexmorgan');
      await db.games.put(makeGame(GAME_LOSS, 1000));
      throw new SyncInterruptedError(
        syncResult({ monthsFetched: 1, savedGames: 1, totalGames: 1 }),
        new ChesscomApiError('network', 'Could not reach chess.com.'),
      );
    });
    renderHome();

    await screen.findByRole('heading', { name: 'Import your games' });
    fireEvent.change(screen.getByLabelText('Chess.com username'), {
      target: { value: 'alexmorgan' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Sync games' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Imported 1 game from 1 month before the sync stopped.');
    expect(screen.getByRole('heading', { name: 'Import your games' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();

    const goToDashboard = await screen.findByRole('button', { name: 'Go to dashboard' });
    await user.click(goToDashboard);
    expect(
      await screen.findByRole('heading', { name: 'Welcome back, @alexmorgan' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Import your games' })).not.toBeInTheDocument();
  });

  it('keeps the empty notice and onboarding after a zero-result sync', async () => {
    mockSync.mockImplementationOnce(async () => {
      await db.profile.put({
        id: 'local',
        chesscomUsername: 'alexmorgan',
        lastSyncedAt: 1767225600000,
        updatedAt: 1,
      });
      return syncResult({ monthsFetched: 0, savedGames: 0, totalGames: 0 });
    });
    renderHome();

    await screen.findByRole('heading', { name: 'Import your games' });
    fireEvent.change(screen.getByLabelText('Chess.com username'), {
      target: { value: 'alexmorgan' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Sync games' }));

    expect(
      await screen.findByText(
        'No public standard games found for alexmorgan yet. Try another import source or add a PGN file.',
      ),
    ).toBeInTheDocument();
    expect(
      await screen.findByText(
        'No public standard games were found for @alexmorgan yet. Try a wider range or another import source below.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Import your games' })).toBeInTheDocument();
  });

  it('keeps onboarding pinned after a successful import until Go to dashboard', async () => {
    const user = userEvent.setup();
    mockSync.mockImplementationOnce(async () => {
      await saveUsername('alexmorgan');
      await db.games.put(makeGame(GAME_LOSS, 1000));
      return syncResult();
    });
    renderHome();

    await screen.findByRole('heading', { name: 'Import your games' });
    fireEvent.change(screen.getByLabelText('Chess.com username'), {
      target: { value: 'alexmorgan' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Sync games' }));

    expect(
      await screen.findByText('Sync complete — 1 game from 1 month. Library: 1 game.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Import your games' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Analyze next game' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Go to dashboard' }));
    expect(
      await screen.findByRole('heading', { name: 'Welcome back, @alexmorgan' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Import your games' })).not.toBeInTheDocument();
  });

  it('imports a PGN file from the onboarding panel', async () => {
    const user = userEvent.setup();
    renderHome();
    await screen.findByRole('heading', { name: 'Import your games' });

    await user.click(screen.getByRole('tab', { name: 'PGN file' }));
    fireEvent.change(screen.getByLabelText('Choose PGN file'), {
      target: { files: [new File([SCHOLARS_PGN], 'game.pgn', { type: 'text/plain' })] },
    });
    await user.click(screen.getByRole('button', { name: 'Import PGN games' }));

    expect(await screen.findByText('Imported 1 game. Library: 1 game.')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Analyze next game' })).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Go to dashboard' })).toBeInTheDocument(),
    );
    await user.click(screen.getByRole('button', { name: 'Analyze next game' }));
    expect(screen.getByText('Game detail marker')).toBeInTheDocument();
  });

  it('shows the daily puzzle, theme mastery and activity widgets on the dashboard', async () => {
    const user = userEvent.setup();
    await saveUsername('alexmorgan');
    const game = makeGame(GAME_DRAW, 1000);
    const duePuzzle = makePuzzle({
      id: 'due',
      gameId: game.id,
      theme: 'missed_capture',
      themes: ['missed_capture'],
      winPercentDrop: 40,
      dueAt: Date.now() - 1000,
      fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    });
    await db.games.put(game);
    await db.analyses.put(makeAnalysis({ gameId: game.id, accuracy: 84.5 }));
    await db.puzzles.bulkPut([
      duePuzzle,
      makePuzzle({
        id: 'later',
        gameId: game.id,
        theme: 'positional',
        themes: ['positional'],
        winPercentDrop: 10,
        dueAt: Date.now() + 100_000,
      }),
    ]);
    await db.reviewEvents.add(
      makePuzzleEvent({ id: 2, puzzleId: 'due', result: 'solved', reviewedAt: Date.now() }),
    );
    renderHome();

    expect(await screen.findByRole('heading', { name: '1 puzzle due' })).toBeInTheDocument();

    const daily = screen.getByRole('region', { name: 'Daily puzzle' });
    expect(
      within(daily).getByRole('img', { name: 'Puzzle position, White to move' }),
    ).toBeInTheDocument();
    expect(within(daily).getByText('Missed capture · from move 5')).toBeInTheDocument();

    const themes = screen.getByRole('region', { name: 'Weakest themes' });
    expect(
      within(themes).getByRole('progressbar', { name: 'Missed capture mastery' }),
    ).toBeInTheDocument();
    expect(within(themes).getByText('Positional play')).toBeInTheDocument();
    expect(within(themes).getByRole('button', { name: 'Open lesson' })).toBeInTheDocument();

    const activity = screen.getByRole('list', { name: 'Latest activity' });
    expect(within(activity).getByText('Solved puzzle')).toBeInTheDocument();
    expect(within(activity).getByText('Analyzed marco vs. alexmorgan')).toBeInTheDocument();

    const quick = screen.getByRole('navigation', { name: 'Quick actions' });
    expect(within(quick).getByRole('link', { name: /Lessons/ })).toHaveTextContent(
      'Missed capture',
    );

    await user.click(within(themes).getByRole('button', { name: 'Open lesson' }));
    expect(await screen.findByText('Lesson detail marker')).toBeInTheDocument();
  });

  it('navigates to puzzles from the daily puzzle card', async () => {
    const user = userEvent.setup();
    await saveUsername('alexmorgan');
    const game = makeGame(GAME_DRAW, 1000);
    await db.games.put(game);
    await db.analyses.put(makeAnalysis({ gameId: game.id, accuracy: 84.5 }));
    await db.puzzles.put(
      makePuzzle({
        id: 'due',
        gameId: game.id,
        dueAt: Date.now() - 1000,
        winPercentDrop: 40,
      }),
    );
    renderHome();

    const daily = await screen.findByRole('region', { name: 'Daily puzzle' });
    await user.click(within(daily).getByRole('button', { name: 'Solve puzzle' }));
    expect(screen.getByText('Puzzles marker')).toBeInTheDocument();
  });

  it('shows blunder rate from analyzed user moves and opens progress from shortcuts', async () => {
    const user = userEvent.setup();
    await saveUsername('alexmorgan');
    const game = makeGame(GAME_WIN, 1000);
    await db.games.put(game);
    await db.analyses.put(makeAnalysis({ gameId: game.id, accuracy: 80 }));
    await db.moveEvals.bulkPut([
      makeMove({ gameId: game.id, ply: 1, color: 'w', classification: 'blunder' }),
      makeMove({ gameId: game.id, ply: 3, color: 'w', classification: 'best' }),
    ]);
    renderHome();

    const stats = await screen.findByRole('group', { name: 'Study stats' });
    expect(within(stats).getByText('50%')).toBeInTheDocument();
    expect(within(stats).getByText('Average of last 1 game')).toBeInTheDocument();

    const quick = screen.getByRole('navigation', { name: 'Quick actions' });
    await user.click(within(quick).getByRole('link', { name: /Progress/ }));
    expect(screen.getByText('Progress marker')).toBeInTheDocument();
  });
});
