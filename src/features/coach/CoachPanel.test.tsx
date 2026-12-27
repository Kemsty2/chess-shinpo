import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../../db/database';
import { saveAnalysis, saveMoveEvals } from '../../db/analysisRepositories';
import { upsertGames } from '../../db/repositories';
import { makeAnalysis, makeGame, makeMove, MATE_IN_ONE_FEN } from '../../test/fixtures/puzzles';
import { CoachPanel } from './CoachPanel';

const responsePayload = {
  lesson: {
    title: 'Finish the attack',
    summary: 'You miss forced mates.',
    concept: 'Check every check first.',
    tips: ['Scan checks.', 'Verify escape squares.'],
    theme: 'missed_mate',
  },
  puzzles: [
    {
      theme: 'missed_mate',
      fen: MATE_IN_ONE_FEN,
      moveCount: 1,
      solution: ['a1a8'],
      title: 'Back rank mate',
      explanation: 'Ra8 is checkmate.',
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

function renderPanel() {
  return render(
    <MemoryRouter initialEntries={['/lessons']}>
      <Routes>
        <Route path="/lessons" element={<CoachPanel />} />
        <Route path="/lessons/ai/:lessonId" element={<LocationMarker />} />
        <Route path="/games" element={<div>Games marker</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

async function seedAnalyzedGame() {
  const game = makeGame();
  await upsertGames([game], db);
  await saveAnalysis(makeAnalysis({ gameId: game.id, accuracy: 84 }), db);
  await saveMoveEvals(
    [
      makeMove({
        gameId: game.id,
        ply: 9,
        moveNumber: 5,
        color: 'w',
        classification: 'blunder',
        tags: ['missed_mate'],
        winPercentDrop: 55,
      }),
    ],
    db,
  );
}

beforeEach(async () => {
  await clearDb();
});

afterEach(async () => {
  vi.unstubAllGlobals();
  await clearDb();
});

describe('CoachPanel', () => {
  it('shows loading then prompts to analyze games when nothing is analyzed', async () => {
    const user = userEvent.setup();
    await upsertGames([makeGame()], db);
    renderPanel();

    expect(screen.getByRole('status')).toHaveTextContent('Reading your analyzed games…');
    expect(await screen.findByRole('heading', { name: 'Analyze games first' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Open games' }));
    expect(screen.getByText('Games marker')).toBeInTheDocument();
  });

  it('summarizes weaknesses, generates puzzles and lists the new lesson', async () => {
    const user = userEvent.setup();
    await seedAnalyzedGame();
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => responsePayload,
    }));
    vi.stubGlobal('fetch', fetchMock);
    renderPanel();

    expect(await screen.findByRole('heading', { name: 'Weakest themes' })).toBeInTheDocument();
    expect(screen.getByText('1 of 1 games analyzed')).toBeInTheDocument();
    expect(screen.getAllByText('Missed mate').length).toBeGreaterThan(0);
    expect(screen.getByText(/55% avg loss · 1 mistakes/)).toBeInTheDocument();
    expect(
      screen.getByText('Each puzzle gets a random length from 1 to 5 moves.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('No AI lessons yet. Generate a batch to create your first one.'),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Generate puzzles' }));

    expect(await screen.findByText('Generated 1 puzzle and 1 lesson.')).toBeInTheDocument();
    const lessonLink = await screen.findByRole('link', { name: /Finish the attack/ });
    expect(lessonLink.getAttribute('href')).toMatch(/^\/lessons\/ai\/coach%3A/);
    expect(screen.getByText('1 puzzle · Open AI lesson →')).toBeInTheDocument();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/llm/generate-puzzles');
    const sent = JSON.parse(String(init.body)) as {
      locale: string;
      count: number;
      moveCounts: number[];
      themes: string[];
      profile: { themes: Array<{ theme: string }> };
    };
    expect(sent).toMatchObject({ locale: 'en', count: 5, themes: ['missed_mate'] });
    expect(sent.moveCounts).toHaveLength(5);
    expect(sent.moveCounts.every((value) => value >= 1 && value <= 5)).toBe(true);
    expect(sent.profile.themes[0]?.theme).toBe('missed_mate');
    expect(await db.puzzles.count()).toBe(1);
    expect(await db.coachLessons.count()).toBe(1);
    const [storedPuzzle] = await db.puzzles.toArray();
    expect(storedPuzzle?.origin).toBe('generated');

    await user.click(lessonLink);
    expect(screen.getByText(/Location: \/lessons\/ai\/coach/)).toBeInTheDocument();
  });

  it('surfaces configuration and validation error messages', async () => {
    const user = userEvent.setup();
    await seedAnalyzedGame();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: false,
        status: 503,
        json: async () => ({ error: 'llm_not_configured' }),
      })),
    );
    renderPanel();

    await screen.findByRole('heading', { name: 'Weakest themes' });
    await user.click(screen.getByRole('button', { name: 'Generate puzzles' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The AI generator is not configured on the server.',
    );

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('offline');
      }),
    );
    await user.click(screen.getByRole('button', { name: 'Generate puzzles' }));
    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Network error while contacting the generator.',
      ),
    );
  });

  it('reports discarded candidates and picks random five-move lengths when random says so', async () => {
    const user = userEvent.setup();
    await seedAnalyzedGame();
    const fiveMovePayload = {
      lesson: {
        title: 'Develop and castle',
        summary: 'Improve your piece play.',
        concept: 'Develop pieces then castle.',
        tips: ['Control the centre.', 'Castle early.'],
        theme: 'positional',
      },
      puzzles: [
        {
          theme: 'positional',
          fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
          moveCount: 5,
          solution: ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5', 'a7a6', 'b5c6', 'd7c6', 'e1g1'],
          title: 'Develop and castle',
          explanation: 'Develop your pieces and castle quickly.',
          difficulty: 'medium',
        },
        {
          theme: 'positional',
          fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
          moveCount: 5,
          solution: ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5', 'a7a6', 'b5c6', 'd7c6', 'e1g1'],
          title: 'Duplicate candidate',
          explanation: 'Same position.',
          difficulty: 'medium',
        },
      ],
    };
    const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
      const sent = JSON.parse(String(init.body)) as { moveCounts: number[] };
      return {
        ok: true,
        status: 200,
        json: async () =>
          sent.moveCounts.every((value) => value === 5) ? fiveMovePayload : responsePayload,
      };
    });
    vi.stubGlobal('fetch', fetchMock);
    renderPanel();

    await screen.findByRole('heading', { name: 'Weakest themes' });
    await user.selectOptions(screen.getByLabelText('Focus'), 'missed_mate');
    vi.spyOn(Math, 'random').mockReturnValue(0.99);
    await user.click(screen.getByRole('button', { name: 'Generate puzzles' }));

    expect(await screen.findByText('Generated 1 puzzle and 1 lesson.')).toBeInTheDocument();
    expect(
      screen.getByText('1 candidate was discarded after chess validation.'),
    ).toBeInTheDocument();
    const sent = JSON.parse(
      (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body as string,
    ) as { moveCounts: number[]; themes: string[] };
    expect(sent.moveCounts).toEqual([5, 5, 5, 5, 5]);
    expect(sent.themes).toEqual(['missed_mate']);
  });
});
