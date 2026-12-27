import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../../db/database';
import { syncPuzzlesFromAnalyses } from '../../db/puzzleRepositories';
import { saveUsername, upsertGames } from '../../db/repositories';
import { makeGame, makePuzzle } from '../../test/fixtures/puzzles';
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

function GameDetailProbe() {
  const location = useLocation();
  return (
    <div>
      Game detail marker
      <span data-testid="game-location">{location.pathname + location.search}</span>
    </div>
  );
}

function LocationMarker() {
  const location = useLocation();
  return <div>{`Location: ${location.pathname}${location.search}`}</div>;
}

function renderPuzzles(path = '/puzzles') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/" element={<div>Home marker</div>} />
        <Route path="/puzzles" element={<PuzzlesPage />} />
        <Route path="/puzzles/play" element={<LocationMarker />} />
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

  it('shows the due overview and opens the puzzle page with Start puzzles', async () => {
    const user = userEvent.setup();
    const now = Date.now();
    await db.puzzles.bulkPut([
      makePuzzle({
        id: 'due',
        dueAt: now - 1000,
        theme: 'missed_capture',
        themes: ['missed_capture'],
      }),
      makePuzzle({
        id: 'later',
        ply: 11,
        dueAt: now + 100_000,
        theme: 'positional',
        themes: ['positional'],
      }),
    ]);

    const first = renderPuzzles();
    expect(await screen.findByRole('heading', { name: '1 puzzle ready' })).toBeInTheDocument();
    const filter = screen.getByRole('group', { name: 'Filter puzzles by theme' });
    expect(within(filter).getByRole('button', { name: 'All themes 1 due' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(
      within(filter).getByRole('button', { name: 'Missed capture 1 due' }),
    ).toBeInTheDocument();
    expect(
      within(filter).getByRole('button', { name: 'Positional play 0 due' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Total').nextElementSibling).toHaveTextContent('2');
    expect(screen.getByText('Themes').nextElementSibling).toHaveTextContent('2');

    await user.click(screen.getByRole('button', { name: 'Start puzzles' }));
    expect(screen.getByText('Location: /puzzles/play')).toBeInTheDocument();
    first.unmount();

    renderPuzzles('/puzzles?theme=missed_capture');
    expect(await screen.findByRole('heading', { name: '1 puzzle ready' })).toBeInTheDocument();
    expect(screen.getByText(/Practice missed capture positions/)).toBeInTheDocument();
    expect(screen.getByText('Due').nextElementSibling).toHaveTextContent('1');
    expect(screen.getByText('Total').nextElementSibling).toHaveTextContent('1');
    expect(screen.getByText('Themes').nextElementSibling).toHaveTextContent('1');
    await user.click(screen.getByRole('button', { name: 'Start puzzles' }));
    expect(screen.getByText('Location: /puzzles/play?theme=missed_capture')).toBeInTheDocument();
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
    expect(await screen.findByRole('heading', { name: '1 puzzle ready' })).toBeInTheDocument();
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

  it('keeps cached puzzles usable when refreshing the library fails', async () => {
    const user = userEvent.setup();
    await db.puzzles.put(makePuzzle({ id: 'cached', dueAt: Date.now() - 1000 }));
    vi.mocked(syncPuzzlesFromAnalyses).mockRejectedValueOnce(
      new Error('Could not rebuild puzzles.'),
    );

    renderPuzzles();

    expect(await screen.findByRole('heading', { name: '1 puzzle ready' })).toBeInTheDocument();
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent("Couldn't refresh puzzles: Could not rebuild puzzles.");

    await user.click(within(alert).getByRole('button', { name: 'Retry refresh' }));
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
    expect(await screen.findByRole('heading', { name: '1 puzzle ready' })).toBeInTheDocument();
  });
});
