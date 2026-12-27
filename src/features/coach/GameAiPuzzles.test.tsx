import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../../db/database';
import {
  makeAnalysis,
  makeCoachLesson,
  makeGame,
  makeMove,
  START_FEN,
} from '../../test/fixtures/puzzles';
import { GameAiPuzzles } from './GameAiPuzzles';

const responsePayload = {
  lesson: {
    title: 'Win material cleanly',
    summary: 'You miss captures.',
    concept: 'Check forcing captures first.',
    tips: ['Scan checks.', 'Verify the recapture.'],
    theme: 'missed_capture',
  },
  puzzles: [
    {
      theme: 'missed_capture',
      fen: START_FEN,
      moveCount: 1,
      solution: ['e2e4'],
      title: 'Take the centre',
      explanation: 'e4 grabs space and opens lines.',
      difficulty: 'easy',
    },
  ],
};

function LocationMarker() {
  const location = useLocation();
  return <div>{`Location: ${location.pathname}${location.search}`}</div>;
}

async function clearDb() {
  await db.transaction(
    'rw',
    [db.games, db.analyses, db.moveEvals, db.puzzles, db.reviewEvents, db.coachLessons],
    async () => {
      await db.games.clear();
      await db.analyses.clear();
      await db.moveEvals.clear();
      await db.puzzles.clear();
      await db.reviewEvents.clear();
      await db.coachLessons.clear();
    },
  );
}

function setupFixture() {
  const game = makeGame({ uuid: 'game-ai-puzzles' });
  const analysis = makeAnalysis({ gameId: game.id, accuracy: 84 });
  const moveEvals = [
    makeMove({ gameId: game.id, ply: 1, moveNumber: 1, color: 'w' }),
    makeMove({
      gameId: game.id,
      ply: 3,
      moveNumber: 2,
      color: 'w',
      classification: 'blunder',
      tags: ['missed_capture'],
      winPercentDrop: 42,
    }),
  ];
  return { game, analysis, moveEvals };
}

function renderGamePuzzles(game: ReturnType<typeof makeGame>) {
  const { analysis, moveEvals } = setupFixture();
  return render(
    <MemoryRouter initialEntries={['/games/source']}>
      <Routes>
        <Route
          path="/games/source"
          element={<GameAiPuzzles game={game} analysis={analysis} moveEvals={moveEvals} />}
        />
        <Route path="/lessons/ai/:lessonId" element={<LocationMarker />} />
        <Route path="/puzzles/play" element={<LocationMarker />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(async () => {
  await clearDb();
});

afterEach(async () => {
  vi.unstubAllGlobals();
  await clearDb();
});

describe('GameAiPuzzles', () => {
  it('generates one AI puzzle from the game analysis and links the new lesson', async () => {
    const user = userEvent.setup();
    const { game, analysis } = setupFixture();
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => responsePayload,
    }));
    vi.stubGlobal('fetch', fetchMock);
    renderGamePuzzles(game);

    expect(screen.getByRole('heading', { name: 'AI puzzles from this game' })).toBeInTheDocument();
    const group = screen.getByRole('group', { name: 'Number of AI puzzles' });
    expect(within(group).getByRole('button', { name: '1 puzzle' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(within(group).getByRole('button', { name: '2 puzzles' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );

    await user.click(screen.getByRole('button', { name: 'Generate AI puzzles' }));

    expect(await screen.findByText('Generated 1 AI puzzle from this game.')).toBeInTheDocument();
    const lessonLink = await screen.findByRole('link', { name: /Win material cleanly/ });
    expect(lessonLink.getAttribute('href')).toMatch(/^\/lessons\/ai\/coach%3A/);
    const practiceLink = screen.getByRole('link', { name: 'Practice' });
    expect(practiceLink.getAttribute('href')).toMatch(/^\/puzzles\/play\?lesson=coach%3A/);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/llm/generate-puzzles');
    const sent = JSON.parse(String(init.body)) as {
      locale: string;
      count: number;
      moveCounts: number[];
      themes: string[];
      profile: { analyzedGames: number; totalGames: number; themes: Array<{ theme: string }> };
    };
    expect(sent).toMatchObject({ locale: 'en', count: 1, themes: ['missed_capture'] });
    expect(sent.moveCounts).toHaveLength(1);
    expect(sent.profile.analyzedGames).toBe(1);
    expect(sent.profile.totalGames).toBe(1);
    expect(sent.profile.themes[0]?.theme).toBe('missed_capture');
    expect(sent).not.toHaveProperty('gameId');
    expect(sent).not.toHaveProperty('game');

    expect(await db.coachLessons.count()).toBe(1);
    const stored = await db.coachLessons.toArray();
    expect(stored[0]).toMatchObject({ gameId: game.id, title: 'Win material cleanly' });
    expect(analysis.gameId).toBe(game.id);
    expect(await db.puzzles.count()).toBe(1);

    await user.click(lessonLink);
    expect(screen.getByText(/Location: \/lessons\/ai\/coach/)).toBeInTheDocument();
  });

  it('offers two puzzles, lists only this game lessons and surfaces configuration errors', async () => {
    const user = userEvent.setup();
    const { game } = setupFixture();
    await db.coachLessons.bulkPut([
      makeCoachLesson({ id: 'coach:game-lesson', title: 'Game lesson', gameId: game.id }),
      makeCoachLesson({ id: 'coach:library-lesson', title: 'Library lesson' }),
    ]);
    const fetchMock = vi.fn(async () => ({
      ok: false,
      status: 503,
      json: async () => ({ error: 'llm_not_configured' }),
    }));
    vi.stubGlobal('fetch', fetchMock);
    renderGamePuzzles(game);

    expect(await screen.findByRole('link', { name: /Game lesson/ })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Library lesson/ })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '2 puzzles' }));
    expect(screen.getByRole('button', { name: '2 puzzles' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await user.click(screen.getByRole('button', { name: 'Generate AI puzzles' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The AI generator is not configured on the server.',
    );
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const sent = JSON.parse(
      (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body as string,
    ) as { count: number; moveCounts: number[] };
    expect(sent.count).toBe(2);
    expect(sent.moveCounts).toHaveLength(2);
  });
});
