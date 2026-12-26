import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../../db/database';
import { saveAnalysis, saveMoveEvals } from '../../db/analysisRepositories';
import {
  listReviewEvents,
  listPuzzles,
  syncPuzzlesFromAnalyses,
} from '../../db/puzzleRepositories';
import { saveUsername, upsertGames } from '../../db/repositories';
import { makeAnalysis, makeGame, makeMove, makePuzzle } from '../../test/fixtures/puzzles';
import { PuzzlesPage } from './PuzzlesPage';

vi.mock('../../db/puzzleRepositories', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../db/puzzleRepositories')>();
  return {
    ...actual,
    syncPuzzlesFromAnalyses: vi.fn(actual.syncPuzzlesFromAnalyses),
  };
});

async function clearDb() {
  await db.transaction(
    'rw',
    [db.games, db.analyses, db.moveEvals, db.puzzles, db.reviewEvents, db.profile],
    async () => {
      await db.games.clear();
      await db.analyses.clear();
      await db.moveEvals.clear();
      await db.puzzles.clear();
      await db.reviewEvents.clear();
      await db.profile.clear();
    },
  );
}

async function seedAnalyzedGame() {
  const game = makeGame();
  await upsertGames([game], db);
  await saveAnalysis(makeAnalysis({ gameId: game.id }), db);
  await saveMoveEvals(
    [
      makeMove({
        gameId: game.id,
        ply: 9,
        moveNumber: 5,
        color: 'w',
        san: 'c4',
        uci: 'c2c4',
        from: 'c2',
        to: 'c4',
        bestMove: 'd2d4',
        bestMoveSan: 'd4',
        bestLine: ['d2d4', 'd7d5'],
        classification: 'blunder',
        tags: ['missed_capture'],
        winPercentDrop: 42,
        cpLoss: 440,
      }),
    ],
    db,
  );
  return game;
}

function GameDetailProbe() {
  const location = useLocation();
  return (
    <div>
      Game detail marker
      <span data-testid="game-location">{location.pathname + location.search}</span>
    </div>
  );
}

function renderPuzzles(path = '/puzzles') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/" element={<div>Home marker</div>} />
        <Route path="/puzzles" element={<PuzzlesPage />} />
        <Route path="/games" element={<div>Games marker</div>} />
        <Route path="/games/:gameId" element={<GameDetailProbe />} />
        <Route path="/lessons" element={<div>Lessons marker</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(async () => {
  vi.mocked(syncPuzzlesFromAnalyses).mockClear();
  await clearDb();
});

afterEach(async () => {
  await clearDb();
});

describe('PuzzlesPage', () => {
  it('shows loading then an empty state that routes to the next onboarding step', async () => {
    const user = userEvent.setup();
    renderPuzzles();

    expect(screen.getByRole('status')).toHaveTextContent('Loading puzzles…');
    expect(await screen.findByRole('heading', { name: 'No puzzles yet' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Lessons' })).toHaveAttribute('href', '/lessons');

    await user.click(await screen.findByRole('button', { name: 'Import games' }));
    expect(screen.getByText('Home marker')).toBeInTheDocument();
  });

  it('deep-links the empty state to the latest unanalyzed game', async () => {
    const user = userEvent.setup();
    await saveUsername('alexmorgan', db);
    await upsertGames([makeGame()], db);
    renderPuzzles();

    expect(await screen.findByRole('heading', { name: 'No puzzles yet' })).toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: 'Analyze next game' }));
    expect(screen.getByText('Game detail marker')).toBeInTheDocument();
    expect(screen.getByTestId('game-location')).toHaveTextContent(
      '/games/game-loss-1?analyze=quick',
    );
  });

  it('builds puzzles from analyzed games and records a solved review', async () => {
    const user = userEvent.setup();
    const game = await seedAnalyzedGame();
    renderPuzzles();

    expect(await screen.findByRole('heading', { name: 'White to play' })).toBeInTheDocument();
    expect(screen.getByText('Puzzle 1 of 1')).toBeInTheDocument();
    expect(screen.getByText(/From your game vs\. danielk · Move 5/)).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /From your game vs\. danielk · Move 5/ }),
    ).toHaveAttribute('href', `/games/${game.id}`);
    expect(screen.getByRole('button', { name: 'Missed capture 1 due' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'd2, white pawn' }));
    expect(screen.getByRole('button', { name: 'd4, empty' })).toHaveAttribute('data-legal', 'true');
    await user.click(screen.getByRole('button', { name: 'd4, empty' }));

    expect(await screen.findByRole('heading', { name: 'Correct' })).toBeInTheDocument();
    expect(screen.getByText('Best line: d4 d5')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Show best move' })).not.toBeInTheDocument();
    const arrow = document.querySelector('[data-arrow="d2-d4"]');
    expect(arrow).toHaveAttribute('data-tone', 'best');
    expect(document.querySelector('[data-tone="mistake"]')).toBeNull();

    await waitFor(async () => {
      expect(await db.reviewEvents.count()).toBe(1);
    });
    const [stored] = await listPuzzles(db);
    expect(stored).toMatchObject({ timesSolved: 1, timesFailed: 0, lastResult: 'solved' });
    expect(stored?.dueAt).toBeGreaterThan(Date.now());
    const [event] = await listReviewEvents(db);
    expect(event).toMatchObject({ result: 'solved', theme: 'missed_capture' });

    await user.click(screen.getByRole('button', { name: 'See results' }));
    expect(screen.getByRole('heading', { name: 'Session complete' })).toBeInTheDocument();
    expect(screen.getByText('Solved 1 of 1.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Back to puzzles' }));
    expect(await screen.findByRole('heading', { name: "You're caught up" })).toBeInTheDocument();
  });

  it('shows the played move and best move after a wrong answer', async () => {
    const user = userEvent.setup();
    await seedAnalyzedGame();
    renderPuzzles();

    await screen.findByRole('heading', { name: 'White to play' });
    await user.click(screen.getByRole('button', { name: 'c2, white pawn' }));
    await user.click(screen.getByRole('button', { name: 'c4, empty' }));

    expect(
      await screen.findByRole('heading', { name: 'Not quite — best was 5. d4' }),
    ).toBeInTheDocument();
    expect(screen.getByText('You played 5. c4.')).toBeInTheDocument();
    expect(document.querySelector('[data-arrow="d2-d4"]')).toHaveAttribute('data-tone', 'best');
    expect(document.querySelector('[data-arrow="c2-c4"]')).toHaveAttribute('data-tone', 'mistake');
    expect(screen.getByText('Best line: d4 d5')).toBeInTheDocument();

    await waitFor(async () => {
      expect(await listReviewEvents(db)).toHaveLength(1);
    });
    const [event] = await listReviewEvents(db);
    expect(event).toMatchObject({ result: 'failed' });
    const [stored] = await listPuzzles(db);
    expect(stored).toMatchObject({ timesFailed: 1, lapses: 1, lastResult: 'failed' });

    await user.click(screen.getByRole('button', { name: 'See results' }));
    expect(screen.getByText('Solved 0 of 1.')).toBeInTheDocument();
    expect(
      screen.getByText('Missed puzzles return in about 10 minutes for another try.'),
    ).toBeInTheDocument();
  });

  it('lets the learner reveal the best move as a missed puzzle', async () => {
    const user = userEvent.setup();
    await db.puzzles.put(makePuzzle({ dueAt: Date.now() - 1000 }));
    renderPuzzles();

    await screen.findByRole('heading', { name: 'White to play' });
    await user.click(screen.getByRole('button', { name: 'Show best move' }));

    expect(await screen.findByRole('heading', { name: 'Best move: 5. d4' })).toBeInTheDocument();
    expect(document.querySelector('[data-arrow="d2-d4"]')).toHaveAttribute('data-tone', 'best');
    expect(document.querySelector('[data-tone="mistake"]')).toBeNull();

    await waitFor(async () => {
      expect(await listReviewEvents(db)).toHaveLength(1);
    });
    expect((await listReviewEvents(db))[0]?.result).toBe('failed');
  });

  it('walks a multi-puzzle session with progress and a final summary', async () => {
    const user = userEvent.setup();
    const now = Date.now();
    await db.puzzles.bulkPut([
      makePuzzle({
        id: 'a',
        ply: 9,
        moveNumber: 5,
        dueAt: now - 1000,
        winPercentDrop: 40,
        theme: 'missed_capture',
        themes: ['missed_capture'],
      }),
      makePuzzle({
        id: 'b',
        ply: 11,
        moveNumber: 6,
        dueAt: now - 1000,
        winPercentDrop: 20,
        bestMove: 'e2e4',
        bestMoveSan: 'e4',
        bestLine: ['e2e4'],
        playedMove: 'g1f3',
        playedMoveSan: 'Nf3',
        theme: 'positional',
        themes: ['positional'],
        tags: [],
      }),
    ]);
    renderPuzzles();

    expect(await screen.findByText('Puzzle 1 of 2')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'White to play' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'd2, white pawn' }));
    await user.click(screen.getByRole('button', { name: 'd4, empty' }));
    await screen.findByRole('heading', { name: 'Correct' });
    await user.click(screen.getByRole('button', { name: 'Next puzzle' }));

    expect(await screen.findByText('Puzzle 2 of 2')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Positional play 1 due' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'e2, white pawn' }));
    await user.click(screen.getByRole('button', { name: 'e4, empty' }));
    await screen.findByRole('heading', { name: 'Correct' });
    await user.click(screen.getByRole('button', { name: 'See results' }));

    expect(screen.getByRole('heading', { name: 'Session complete' })).toBeInTheDocument();
    expect(screen.getByText('Solved 2 of 2.')).toBeInTheDocument();
    await waitFor(async () => {
      expect(await db.reviewEvents.count()).toBe(2);
    });
  });

  it('shows caught-up and theme-filtered empty states', async () => {
    const user = userEvent.setup();
    const now = Date.now();
    await db.puzzles.bulkPut([
      makePuzzle({
        id: 'due',
        theme: 'missed_capture',
        themes: ['missed_capture'],
        dueAt: now - 1000,
      }),
      makePuzzle({
        id: 'later',
        dueAt: now + 100_000,
        theme: 'positional',
        themes: ['positional'],
      }),
    ]);
    const { unmount } = renderPuzzles('/puzzles?theme=positional');
    expect(
      await screen.findByRole('heading', { name: 'No puzzles due in this theme' }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Show all themes' }));
    expect(await screen.findByRole('heading', { name: 'White to play' })).toBeInTheDocument();
    const filter = screen.getByRole('group', { name: 'Filter puzzles by theme' });
    expect(within(filter).getByRole('button', { name: 'All themes 1 due' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(within(filter).getByRole('button', { name: 'Missed capture 1 due' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(within(filter).getByRole('button', { name: 'Positional play 0 due' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    unmount();

    await db.puzzles.clear();
    await db.puzzles.put(makePuzzle({ id: 'later', dueAt: now + 100_000 }));
    renderPuzzles();
    expect(await screen.findByRole('heading', { name: "You're caught up" })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Browse lessons' }));
    expect(screen.getByText('Lessons marker')).toBeInTheDocument();
  });

  it('keeps an in-progress session when the active theme filter is clicked again', async () => {
    const user = userEvent.setup();
    await db.puzzles.put(makePuzzle({ id: 'due', dueAt: Date.now() - 1000 }));
    renderPuzzles();

    await screen.findByRole('heading', { name: 'White to play' });
    await user.click(screen.getByRole('button', { name: 'd2, white pawn' }));
    await user.click(screen.getByRole('button', { name: 'd4, empty' }));
    expect(await screen.findByRole('heading', { name: 'Correct' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^All themes/ }));
    expect(screen.getByRole('heading', { name: 'Correct' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'See results' })).toBeInTheDocument();
  });

  it('keeps cached puzzles usable when refreshing the library fails', async () => {
    const user = userEvent.setup();
    await db.puzzles.put(makePuzzle({ id: 'cached', dueAt: Date.now() - 1000 }));
    vi.mocked(syncPuzzlesFromAnalyses).mockRejectedValueOnce(
      new Error('Could not rebuild puzzles.'),
    );

    renderPuzzles();

    expect(await screen.findByRole('heading', { name: 'White to play' })).toBeInTheDocument();
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent("Couldn't refresh puzzles: Could not rebuild puzzles.");

    await user.click(within(alert).getByRole('button', { name: 'Retry refresh' }));
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
    expect(await screen.findByRole('heading', { name: 'White to play' })).toBeInTheDocument();
  });
});
