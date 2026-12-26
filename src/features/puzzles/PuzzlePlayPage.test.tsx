import { render, screen, waitFor } from '@testing-library/react';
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
import { upsertGames } from '../../db/repositories';
import { makeAnalysis, makeGame, makeMove, makePuzzle } from '../../test/fixtures/puzzles';
import { PuzzlePlayPage } from './PuzzlePlayPage';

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

function LocationMarker() {
  const location = useLocation();
  return <div>{`Location: ${location.pathname}${location.search}`}</div>;
}

function renderPlay(path = '/puzzles/play') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/" element={<div>Home marker</div>} />
        <Route path="/puzzles" element={<LocationMarker />} />
        <Route path="/puzzles/play" element={<PuzzlePlayPage />} />
        <Route path="/games" element={<div>Games marker</div>} />
        <Route path="/games/:gameId" element={<div>Game detail marker</div>} />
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

describe('PuzzlePlayPage', () => {
  it('shows loading then solves a puzzle and records the review', async () => {
    const user = userEvent.setup();
    const game = await seedAnalyzedGame();
    renderPlay();

    expect(screen.getByRole('status')).toHaveTextContent('Loading puzzle…');
    expect(await screen.findByRole('heading', { name: 'White to play' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Solve puzzles' })).toBeInTheDocument();
    expect(screen.getByText('Puzzle 1 of 1')).toBeInTheDocument();
    expect(screen.getByText(/From your game vs\. danielk · Move 5/)).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /From your game vs\. danielk · Move 5/ }),
    ).toHaveAttribute('href', `/games/${game.id}`);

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
    expect(screen.getByText('Location: /puzzles')).toBeInTheDocument();
  });

  it('shows the played move and best move after a wrong answer', async () => {
    const user = userEvent.setup();
    await seedAnalyzedGame();
    renderPlay();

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
    renderPlay();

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
    renderPlay();

    expect(await screen.findByText('Puzzle 1 of 2')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'White to play' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'd2, white pawn' }));
    await user.click(screen.getByRole('button', { name: 'd4, empty' }));
    await screen.findByRole('heading', { name: 'Correct' });
    await user.click(screen.getByRole('button', { name: 'Next puzzle' }));

    expect(await screen.findByText('Puzzle 2 of 2')).toBeInTheDocument();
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

  it('navigates between puzzles and keeps answered feedback without re-recording', async () => {
    const user = userEvent.setup();
    const now = Date.now();
    await db.puzzles.bulkPut([
      makePuzzle({ id: 'a', dueAt: now - 1000, winPercentDrop: 40 }),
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
    renderPlay();

    expect(await screen.findByText('Puzzle 1 of 2')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText('Puzzle 2 of 2')).toBeInTheDocument();
    expect(await db.reviewEvents.count()).toBe(0);

    await user.click(screen.getByRole('button', { name: 'Previous' }));
    expect(await screen.findByText('Puzzle 1 of 2')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'd2, white pawn' }));
    await user.click(screen.getByRole('button', { name: 'd4, empty' }));
    expect(await screen.findByRole('heading', { name: 'Correct' })).toBeInTheDocument();
    await waitFor(async () => {
      expect(await db.reviewEvents.count()).toBe(1);
    });

    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText('Puzzle 2 of 2')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Previous' }));
    expect(await screen.findByText('Puzzle 1 of 2')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Correct' })).toBeInTheDocument();
    expect(await db.reviewEvents.count()).toBe(1);

    await user.click(screen.getByRole('button', { name: 'Next' }));
    await screen.findByText('Puzzle 2 of 2');
    await user.click(screen.getByRole('button', { name: 'e2, white pawn' }));
    await user.click(screen.getByRole('button', { name: 'e4, empty' }));
    await screen.findByRole('heading', { name: 'Correct' });
    await waitFor(async () => {
      expect(await db.reviewEvents.count()).toBe(2);
    });
    await user.click(screen.getByRole('button', { name: 'See results' }));
    expect(screen.getByText('Solved 2 of 2.')).toBeInTheDocument();
  });

  it('reports skipped puzzles when finishing with the navigation controls', async () => {
    const user = userEvent.setup();
    const now = Date.now();
    await db.puzzles.bulkPut([
      makePuzzle({ id: 'a', dueAt: now - 1000 }),
      makePuzzle({
        id: 'b',
        ply: 11,
        moveNumber: 6,
        dueAt: now - 1000,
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
    renderPlay();

    await screen.findByText('Puzzle 1 of 2');
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await screen.findByText('Puzzle 2 of 2');
    await user.click(screen.getByRole('button', { name: 'Results' }));

    expect(screen.getByRole('heading', { name: 'Session complete' })).toBeInTheDocument();
    expect(screen.getByText('Solved 0 of 2.')).toBeInTheDocument();
    expect(screen.getByText('2 puzzles skipped.')).toBeInTheDocument();
    expect(await db.reviewEvents.count()).toBe(0);
  });

  it('shows theme-filtered and caught-up states and clears the theme filter in place', async () => {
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
    const { unmount } = renderPlay('/puzzles/play?theme=positional');
    expect(
      await screen.findByRole('heading', { name: 'No puzzles due in this theme' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Positional play' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Show all themes' }));
    expect(await screen.findByRole('heading', { name: 'White to play' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Solve puzzles' })).toBeInTheDocument();
    await waitFor(async () => {
      expect(screen.queryByRole('heading', { name: 'No puzzles due in this theme' })).toBeNull();
    });
    unmount();

    await db.puzzles.clear();
    await db.puzzles.put(makePuzzle({ id: 'later', dueAt: now + 100_000 }));
    renderPlay();
    expect(await screen.findByRole('heading', { name: "You're caught up" })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Browse lessons' }));
    expect(screen.getByText('Lessons marker')).toBeInTheDocument();
  });

  it('shows an empty state and an error state when puzzles cannot be prepared', async () => {
    const user = userEvent.setup();
    const { unmount } = renderPlay();
    expect(await screen.findByRole('heading', { name: 'No puzzles yet' })).toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: 'Import games' }));
    expect(screen.getByText('Home marker')).toBeInTheDocument();
    unmount();

    vi.mocked(syncPuzzlesFromAnalyses).mockRejectedValueOnce(
      new Error('Could not rebuild puzzles.'),
    );
    renderPlay();
    expect(
      await screen.findByRole('heading', { name: "Couldn't prepare puzzles" }),
    ).toBeInTheDocument();
    expect(screen.getByText('Could not rebuild puzzles.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { name: 'No puzzles yet' })).toBeInTheDocument();
  });

  it('keeps cached puzzles usable when refreshing the library fails', async () => {
    const user = userEvent.setup();
    await db.puzzles.put(makePuzzle({ id: 'cached', dueAt: Date.now() - 1000 }));
    vi.mocked(syncPuzzlesFromAnalyses).mockRejectedValueOnce(
      new Error('Could not rebuild puzzles.'),
    );
    renderPlay();

    expect(await screen.findByRole('heading', { name: 'White to play' })).toBeInTheDocument();
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent("Couldn't refresh puzzles: Could not rebuild puzzles.");
    await user.click(screen.getByRole('button', { name: 'Retry refresh' }));
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
    expect(await screen.findByRole('heading', { name: 'White to play' })).toBeInTheDocument();
  });
});
