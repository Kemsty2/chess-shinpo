import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '../../db/database';
import { makePuzzle } from '../../test/fixtures/puzzles';
import { LessonsPage } from './LessonsPage';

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

function renderLessons() {
  return render(
    <MemoryRouter initialEntries={['/lessons']}>
      <Routes>
        <Route path="/" element={<div>Home marker</div>} />
        <Route path="/lessons" element={<LessonsPage />} />
        <Route path="/lessons/:theme" element={<div>Lesson detail marker</div>} />
        <Route path="/games" element={<div>Games marker</div>} />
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

describe('LessonsPage', () => {
  it('shows loading then an empty state with a review action', async () => {
    const user = userEvent.setup();
    renderLessons();

    expect(screen.getByRole('status')).toHaveTextContent('Loading lessons…');
    expect(await screen.findByRole('heading', { name: 'No lessons yet' })).toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: 'Import games' }));
    expect(screen.getByText('Home marker')).toBeInTheDocument();
  });

  it('orders lesson themes by weighted loss and links to each lesson', async () => {
    const user = userEvent.setup();
    const now = Date.now();
    await db.puzzles.bulkPut([
      makePuzzle({
        id: 'cap-1',
        theme: 'missed_capture',
        themes: ['missed_capture'],
        winPercentDrop: 40,
        dueAt: now - 1000,
        intervalDays: 21,
        lastReviewedAt: now - 3_600_000,
      }),
      makePuzzle({
        id: 'cap-2',
        theme: 'missed_capture',
        themes: ['missed_capture'],
        winPercentDrop: 20,
        dueAt: now + 100_000,
        intervalDays: 0,
      }),
      makePuzzle({
        id: 'pos-1',
        theme: 'positional',
        themes: ['positional'],
        winPercentDrop: 30,
        dueAt: now + 100_000,
      }),
    ]);
    renderLessons();

    expect(await screen.findByRole('heading', { name: 'Lessons' })).toBeInTheDocument();
    const list = await screen.findByRole('list', { name: 'Lesson themes' });
    const links = within(list).getAllByRole('link');
    expect(links).toHaveLength(2);
    expect(links[0]).toHaveAttribute('href', '/lessons/missed_capture');
    expect(links[1]).toHaveAttribute('href', '/lessons/positional');

    const first = links[0]!;
    expect(within(first).getByRole('heading', { name: 'Missed capture' })).toBeInTheDocument();
    expect(within(first).getByText('2 mistakes')).toBeInTheDocument();
    expect(within(first).getByText('30% avg loss')).toBeInTheDocument();
    expect(within(first).getByText('1 due')).toBeInTheDocument();
    expect(within(first).getByText(/Last drilled/)).toBeInTheDocument();
    expect(within(first).getByText(/Open lesson/)).toBeInTheDocument();
    expect(
      within(first).getByRole('progressbar', { name: 'Missed capture mastery' }),
    ).toHaveAttribute('aria-valuenow', '50');

    const second = links[1]!;
    expect(within(second).getByText('1 mistake')).toBeInTheDocument();
    expect(within(second).getByText('Caught up')).toBeInTheDocument();
    expect(within(second).getByText('Not drilled yet')).toBeInTheDocument();
    expect(within(second).getByText(/Open lesson/)).toBeInTheDocument();

    await user.click(links[0]!);
    expect(screen.getByText('Lesson detail marker')).toBeInTheDocument();
  });
});
