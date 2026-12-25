import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '../db/database';
import { makePuzzle } from '../test/fixtures/puzzles';
import { HomePage } from './HomePage';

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

function renderHome() {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/games" element={<div>Games marker</div>} />
        <Route path="/puzzles" element={<div>Puzzles marker</div>} />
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

describe('HomePage', () => {
  it('shows the onboarding copy without build-status clutter or puzzles', async () => {
    renderHome();
    expect(screen.getByRole('heading', { name: 'Welcome to Chess Shinpo' })).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Turn your last game into your next lesson.' }),
    ).toBeInTheDocument();
    expect(screen.queryByText('Build progress')).not.toBeInTheDocument();
    expect(screen.queryByText('of 7 phases')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Import & replay' })).not.toBeInTheDocument();
    expect(screen.queryByText("Today's review")).not.toBeInTheDocument();
  });

  it('shows due review and the weakest theme when puzzles exist', async () => {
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
    renderHome();

    expect(await screen.findByRole('heading', { name: '1 puzzle due' })).toBeInTheDocument();
    expect(
      screen.getByText('Weakest theme: Missed capture · 40% average loss.'),
    ).toBeInTheDocument();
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
});
