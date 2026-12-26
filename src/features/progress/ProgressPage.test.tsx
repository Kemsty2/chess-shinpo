import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '../../db/database';
import { saveAnalysis, saveMoveEvals } from '../../db/analysisRepositories';
import { saveUsername, upsertGames } from '../../db/repositories';
import { makeAnalysis, makeGame, makeMove, makePuzzle } from '../../test/fixtures/puzzles';
import { ProgressPage } from './ProgressPage';

const DAY = 24 * 60 * 60 * 1000;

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

function renderProgress() {
  return render(
    <MemoryRouter initialEntries={['/progress']}>
      <Routes>
        <Route path="/" element={<div>Home marker</div>} />
        <Route path="/progress" element={<ProgressPage />} />
        <Route path="/games" element={<div>Games marker</div>} />
        <Route path="/games/:gameId" element={<div>Game detail marker</div>} />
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

describe('ProgressPage', () => {
  it('shows loading then an empty state that points at the next step', async () => {
    const user = userEvent.setup();
    renderProgress();

    expect(screen.getByRole('status')).toHaveTextContent('Loading progress…');
    expect(await screen.findByRole('heading', { name: 'Your progress' })).toBeInTheDocument();
    expect(
      await screen.findByRole('heading', { name: 'No progress data yet' }),
    ).toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: 'Import games' }));
    expect(screen.getByText('Home marker')).toBeInTheDocument();
  });

  it('deep-links the empty state to the latest unanalyzed game', async () => {
    const user = userEvent.setup();
    await saveUsername('alexmorgan', db);
    await upsertGames([makeGame()], db);
    renderProgress();

    expect(
      await screen.findByRole('heading', { name: 'No progress data yet' }),
    ).toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: 'Analyze latest game' }));
    expect(screen.getByText('Game detail marker')).toBeInTheDocument();
  });

  it('shows accuracy, blunder rate, phase breakdown, theme mastery and activity', async () => {
    const now = Date.now();
    const game1 = makeGame({ uuid: 'g1', url: 'https://www.chess.com/game/live/g1' });
    const game2 = makeGame({
      uuid: 'g2',
      url: 'https://www.chess.com/game/live/g2',
      white: { username: 'alexmorgan', rating: 1200, result: 'win' },
      black: { username: 'rival', rating: 1200, result: 'resigned' },
    });
    await upsertGames([game1, game2], db);
    await saveAnalysis(
      makeAnalysis({ gameId: game1.id, completedAt: now - 2 * DAY, accuracy: 80 }),
      db,
    );
    await saveAnalysis(
      makeAnalysis({ gameId: game2.id, completedAt: now - DAY, accuracy: 90 }),
      db,
    );
    await saveMoveEvals(
      [
        makeMove({
          gameId: game1.id,
          ply: 9,
          moveNumber: 5,
          color: 'w',
          classification: 'blunder',
        }),
        makeMove({
          gameId: game1.id,
          ply: 10,
          moveNumber: 5,
          color: 'b',
          classification: 'blunder',
        }),
        makeMove({
          gameId: game1.id,
          ply: 69,
          moveNumber: 35,
          color: 'w',
          classification: 'good',
        }),
        makeMove({
          gameId: game2.id,
          ply: 23,
          moveNumber: 12,
          color: 'w',
          classification: 'blunder',
        }),
        makeMove({
          gameId: game2.id,
          ply: 27,
          moveNumber: 14,
          color: 'w',
          classification: 'good',
        }),
      ],
      db,
    );
    await db.puzzles.bulkPut([
      makePuzzle({
        id: 'cap',
        gameId: game1.id,
        theme: 'missed_capture',
        themes: ['missed_capture'],
        intervalDays: 21,
        dueAt: now + DAY,
      }),
      makePuzzle({
        id: 'pos',
        gameId: game2.id,
        theme: 'positional',
        themes: ['positional'],
        intervalDays: 0,
        dueAt: now + DAY,
      }),
    ]);
    await db.reviewEvents.bulkAdd([
      {
        puzzleId: 'cap',
        gameId: game1.id,
        theme: 'missed_capture',
        result: 'solved',
        reviewedAt: now,
      },
      {
        puzzleId: 'cap',
        gameId: game1.id,
        theme: 'missed_capture',
        result: 'solved',
        reviewedAt: now - DAY,
      },
      {
        puzzleId: 'pos',
        gameId: game2.id,
        theme: 'positional',
        result: 'failed',
        reviewedAt: now - DAY,
      },
    ]);

    renderProgress();

    expect(await screen.findByRole('heading', { name: 'Your progress' })).toBeInTheDocument();
    const summary = await screen.findByRole('region', { name: 'Progress summary' });
    expect(within(summary).getByText('Accuracy').nextElementSibling).toHaveTextContent('85.0%');
    expect(within(summary).getByText('Blunder rate').nextElementSibling).toHaveTextContent('50%');
    expect(within(summary).getByText('Puzzles solved').nextElementSibling).toHaveTextContent('2');
    expect(within(summary).getByText('Streak').nextElementSibling).toHaveTextContent('3');

    expect(screen.getByRole('img', { name: 'Accuracy trend across 2 games' })).toBeInTheDocument();
    expect(screen.getByRole('table', { name: 'Accuracy by game' })).toBeInTheDocument();

    expect(screen.getByRole('progressbar', { name: 'Opening blunder rate' })).toHaveAttribute(
      'aria-valuenow',
      '100',
    );
    expect(screen.getByRole('progressbar', { name: 'Middlegame blunder rate' })).toHaveAttribute(
      'aria-valuenow',
      '50',
    );
    expect(screen.getByRole('progressbar', { name: 'Endgame blunder rate' })).toHaveAttribute(
      'aria-valuenow',
      '0',
    );

    const mastery = screen.getByRole('list', { name: 'Theme mastery' });
    expect(
      within(mastery).getByRole('progressbar', { name: 'Missed capture mastery' }),
    ).toHaveAttribute('aria-valuenow', '100');
    expect(
      within(mastery).getByRole('progressbar', { name: 'Positional play mastery' }),
    ).toHaveAttribute('aria-valuenow', '0');

    const activity = screen.getByRole('list', { name: 'Recent activity' });
    expect(within(activity).getAllByText('Solved puzzle').length).toBeGreaterThan(0);
    expect(
      within(activity).getByText(`Analyzed ${game1.white.username} vs. ${game1.black.username}`),
    ).toBeInTheDocument();
    expect(within(activity).getAllByRole('link').length).toBeGreaterThan(0);
    await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument());
  });
});
