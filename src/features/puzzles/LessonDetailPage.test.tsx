import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '../../db/database';
import { upsertGames } from '../../db/repositories';
import { makeGame, makePuzzle } from '../../test/fixtures/puzzles';
import { LessonDetailPage } from './LessonDetailPage';

async function clearDb() {
  await db.transaction(
    'rw',
    [db.games, db.analyses, db.moveEvals, db.puzzles, db.reviewEvents],
    async () => {
      await db.games.clear();
      await db.analyses.clear();
      await db.moveEvals.clear();
      await db.puzzles.clear();
      await db.reviewEvents.clear();
    },
  );
}

function LocationMarker() {
  const location = useLocation();
  return <div>{`Location: ${location.pathname}${location.search}`}</div>;
}

function renderDetail(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/lessons/:theme" element={<LessonDetailPage />} />
        <Route path="/lessons" element={<div>Lessons marker</div>} />
        <Route path="/puzzles" element={<LocationMarker />} />
        <Route path="/puzzles/play" element={<LocationMarker />} />
        <Route path="/games/:gameId" element={<div>Game marker</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(async () => {
  await clearDb();
});

afterEach(async () => {
  await clearDb();
});

describe('LessonDetailPage', () => {
  it('shows loading and rejects unknown themes', async () => {
    renderDetail('/lessons/not-a-theme');
    expect(screen.getByRole('status')).toHaveTextContent('Loading lesson…');
    expect(await screen.findByRole('heading', { name: 'Theme not found' })).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Back to lessons' }));
    expect(screen.getByText('Lessons marker')).toBeInTheDocument();
  });

  it('shows an empty lesson when the theme has no examples', async () => {
    renderDetail('/lessons/missed_capture');
    expect(await screen.findByRole('heading', { name: 'No examples yet' })).toBeInTheDocument();
    expect(screen.getByText(/Analyze a game with this mistake/)).toBeInTheDocument();
  });

  it('renders the concept, stats, example boards and drill action', async () => {
    const user = userEvent.setup();
    const game = makeGame();
    await upsertGames([game], db);
    await db.puzzles.bulkPut([
      makePuzzle({
        id: `${game.id}:9`,
        gameId: game.id,
        ply: 9,
        moveNumber: 5,
        theme: 'missed_capture',
        themes: ['missed_capture'],
        playedMove: 'c2c4',
        playedMoveSan: 'c4',
        bestMove: 'd2d4',
        bestMoveSan: 'd4',
        winPercentDrop: 40,
        intervalDays: 21,
      }),
      makePuzzle({
        id: `${game.id}:11`,
        gameId: game.id,
        ply: 11,
        moveNumber: 6,
        theme: 'missed_capture',
        themes: ['missed_capture'],
        playedMove: 'g1f3',
        playedMoveSan: 'Nf3',
        bestMove: 'e2e4',
        bestMoveSan: 'e4',
        bestLine: ['e2e4'],
        winPercentDrop: 20,
        intervalDays: 0,
      }),
    ]);
    renderDetail('/lessons/missed_capture');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Missed capture' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Free material rarely stays free/)).toBeInTheDocument();
    expect(screen.getByText('Your mistakes').nextElementSibling).toHaveTextContent('2');
    expect(screen.getByText('Average loss').nextElementSibling).toHaveTextContent('30%');
    expect(screen.getByText('Mastery').nextElementSibling).toHaveTextContent('50%');

    const examples = screen.getByRole('list', { name: 'Lesson examples' });
    const boards = within(examples).getAllByRole('img', { name: /Example position/ });
    expect(boards).toHaveLength(2);
    const bestArrow = document.querySelector('[data-arrow="d2-d4"]');
    expect(bestArrow).toHaveAttribute('data-tone', 'best');
    expect(document.querySelector('[data-arrow="c2-c4"]')).toHaveAttribute('data-tone', 'mistake');
    expect(within(examples).getByText('5. c4')).toBeInTheDocument();
    expect(within(examples).getByText('Best: d4')).toBeInTheDocument();
    expect(within(examples).getAllByText('Blunder').length).toBeGreaterThan(0);

    const gameLinks = within(examples).getAllByRole('link', {
      name: 'alexmorgan vs. danielk',
    });
    expect(gameLinks.length).toBeGreaterThan(0);
    expect(gameLinks[0]).toHaveAttribute('href', `/games/${encodeURIComponent(game.id)}`);

    await user.click(screen.getByRole('button', { name: 'Drill this theme' }));
    expect(screen.getByText('Location: /puzzles/play?theme=missed_capture')).toBeInTheDocument();
  });

  it('falls back to a generic game link when the source game is missing', async () => {
    await db.puzzles.put(
      makePuzzle({
        id: 'orphan',
        gameId: 'missing-game',
        theme: 'missed_fork',
        themes: ['missed_fork'],
        tags: ['missed_fork'],
      }),
    );
    renderDetail('/lessons/missed_fork');
    expect(await screen.findByText('A fork was available. Best was 5. d4.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open game review' })).toHaveAttribute(
      'href',
      '/games/missing-game',
    );
  });
});
