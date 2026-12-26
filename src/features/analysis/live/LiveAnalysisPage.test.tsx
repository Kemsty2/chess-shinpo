import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { FakeEngine } from '../../../test/fixtures/analysis';
import type { EngineClient, EngineEvaluation } from '../types';
import { LiveAnalysisPage } from './LiveAnalysisPage';
import { STARTING_FEN } from './liveParams';

const CHECKMATE_FEN = 'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3';

const EVALUATION: EngineEvaluation = {
  score: { type: 'cp', value: 35 },
  bestMove: 'e2e4',
  pv: ['e2e4', 'e7e5'],
  depth: 12,
};

function renderAnalysis(path = '/analysis', createEngine?: () => EngineClient) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route
          path="/analysis"
          element={<LiveAnalysisPage {...(createEngine ? { createEngine } : {})} />}
        />
        <Route path="/games/:gameId" element={<div>Game marker</div>} />
        <Route path="/puzzles/play" element={<div>Puzzle marker</div>} />
        <Route path="/" element={<div>Home marker</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

function analysisPath(params: Record<string, string>): string {
  return `/analysis?${new URLSearchParams(params).toString()}`;
}

describe('LiveAnalysisPage', () => {
  it('loads a game position, shows engine suggestions and links back to the game', async () => {
    const user = userEvent.setup();
    const engine = new FakeEngine(() => EVALUATION);
    const { container } = renderAnalysis(
      analysisPath({
        fen: STARTING_FEN,
        orientation: 'white',
        from: 'game',
        gameId: 'game-42',
      }),
      () => engine,
    );

    expect(screen.getByRole('heading', { name: 'Live analysis' })).toBeInTheDocument();
    expect(screen.getByText('White to move')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Analysis board and controls' })).toBeInTheDocument();
    expect(
      screen.getByRole('group', { name: 'Chess analysis board at Starting position' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Back to game' })).toBeInTheDocument();

    expect(await screen.findByText('1. e4')).toBeInTheDocument();
    expect(screen.getByText('Best move')).toBeInTheDocument();
    expect(screen.getAllByText('+0.35').length).toBeGreaterThan(0);
    expect(screen.getByText('White is slightly better')).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Best line' })).toBeInTheDocument();
    expect(
      screen.getByText('No immediate tactical motif — a quiet improvement.'),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(container.querySelector('[data-arrow="e2-e4"]')).toHaveAttribute('data-tone', 'best');
    });
    expect(engine.calls[0]).toEqual({ fen: STARTING_FEN, depth: 12 });

    await user.click(screen.getByRole('button', { name: 'Back to game' }));
    expect(screen.getByText('Game marker')).toBeInTheDocument();
  });

  it('lets either side move pieces, updates suggestions, previews the line and undoes or resets', async () => {
    const user = userEvent.setup();
    const engine = new FakeEngine((request) => {
      if (request.fen.includes('4P3') && request.fen.includes('4p3')) {
        return {
          score: { type: 'cp', value: 20 },
          bestMove: 'g1f3',
          pv: ['g1f3'],
          depth: request.depth,
        };
      }
      if (request.fen.includes('4P3')) {
        return {
          score: { type: 'cp', value: -20 },
          bestMove: 'e7e5',
          pv: ['e7e5'],
          depth: request.depth,
        };
      }
      return EVALUATION;
    });
    const { container } = renderAnalysis(analysisPath({ fen: STARTING_FEN }), () => engine);

    expect(await screen.findByText('1. e4')).toBeInTheDocument();
    const firstSquare = () =>
      container
        .querySelector('[aria-label^="Chess analysis board"] > div')
        ?.firstElementChild?.getAttribute('data-square');
    expect(firstSquare()).toBe('a8');

    await user.click(screen.getByRole('button', { name: 'Flip board' }));
    expect(firstSquare()).toBe('h1');

    await user.click(screen.getByRole('button', { name: 'e2, white pawn' }));
    expect(screen.getByRole('button', { name: 'e2, white pawn' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('button', { name: 'e4, empty' })).toHaveAttribute('data-legal', 'true');
    await user.click(screen.getByRole('button', { name: 'e4, empty' }));

    expect(await screen.findByText('1... e5')).toBeInTheDocument();
    expect(screen.getByText('Black to move')).toBeInTheDocument();
    await waitFor(() => expect(engine.calls.at(-1)?.fen).toContain('4P3'));
    const history = screen.getByRole('region', { name: 'Move history' });
    const firstHistoryItem = within(history).getByText('1. e4').closest('li');
    expect(firstHistoryItem).toHaveAttribute('data-classification', 'book');
    expect(within(firstHistoryItem!).getByText('Book')).toBeInTheDocument();
    await waitFor(() =>
      expect(container.querySelector('[data-classification-icon="book"]')).toBeInTheDocument(),
    );

    await user.click(screen.getByRole('button', { name: 'e7, black pawn' }));
    expect(screen.getByRole('button', { name: 'e7, black pawn' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await user.click(screen.getByRole('button', { name: 'e5, empty' }));
    expect(await screen.findByText('2. Nf3')).toBeInTheDocument();
    expect(within(history).getByText('1... e5')).toBeInTheDocument();

    // Preview the engine's main line, then return to the live position.
    const line = screen.getByRole('group', { name: 'Best line' });
    await user.click(within(line).getByRole('button', { name: 'Nf3' }));
    expect(
      screen.getByRole('img', { name: 'Chess analysis board at Best line · 2. Nf3' }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Back to position' }));
    expect(
      screen.getByRole('group', { name: 'Chess analysis board at 1... e5' }),
    ).toBeInTheDocument();

    const nav = screen.getByRole('group', { name: 'Move navigation' });
    expect(within(nav).getByRole('button', { name: 'Next move' })).toBeDisabled();
    expect(within(nav).getByRole('button', { name: 'Last move' })).toBeDisabled();
    await user.click(within(nav).getByRole('button', { name: 'Previous move' }));
    expect(
      screen.getByRole('group', { name: 'Chess analysis board at 1. e4' }),
    ).toBeInTheDocument();
    expect(within(history).getByText('1. e4').closest('li')).toHaveAttribute(
      'aria-current',
      'step',
    );
    expect(within(nav).getByRole('button', { name: 'Next move' })).toBeEnabled();
    await user.click(within(nav).getByRole('button', { name: 'Last move' }));
    expect(
      screen.getByRole('group', { name: 'Chess analysis board at 1... e5' }),
    ).toBeInTheDocument();
    await user.click(within(nav).getByRole('button', { name: 'First move' }));
    expect(
      screen.getByRole('group', { name: 'Chess analysis board at Starting position' }),
    ).toBeInTheDocument();
    expect(within(nav).getByRole('button', { name: 'First move' })).toBeDisabled();
    await user.click(within(nav).getByRole('button', { name: 'Last move' }));

    await user.click(screen.getByRole('button', { name: 'Undo move' }));
    expect(
      screen.getByRole('group', { name: 'Chess analysis board at 1. e4' }),
    ).toBeInTheDocument();
    expect(within(history).queryByText('1... e5')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Reset position' }));
    expect(
      screen.getByRole('group', { name: 'Chess analysis board at Starting position' }),
    ).toBeInTheDocument();
    expect(
      within(history).getByText('No moves played yet. Play a move on the board to explore a line.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Undo move' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Reset position' })).toBeDisabled();
  });

  it('classifies every played move and marks the current move on the board', async () => {
    const user = userEvent.setup();
    const engine = new FakeEngine((request) => {
      if (request.fen.includes('/8/P7/')) {
        return {
          score: { type: 'cp', value: 400 },
          bestMove: 'd7d5',
          pv: ['d7d5'],
          depth: request.depth,
        };
      }
      return {
        score: { type: 'cp', value: 100 },
        bestMove: 'e2e4',
        pv: ['e2e4'],
        depth: request.depth,
      };
    });
    const { container } = renderAnalysis(analysisPath({ fen: STARTING_FEN }), () => engine);

    expect(await screen.findByText('1. e4')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'a2, white pawn' }));
    await user.click(screen.getByRole('button', { name: 'a3, empty' }));

    const history = screen.getByRole('region', { name: 'Move history' });
    const item = await within(history).findByText('1. a3');
    const row = item.closest('li');
    await waitFor(() => expect(row).toHaveAttribute('data-classification', 'blunder'));
    expect(within(row!).getByText('Blunder')).toBeInTheDocument();
    expect(row).toHaveAttribute('data-classification', 'blunder');
    await waitFor(() =>
      expect(container.querySelector('[data-classification-icon="blunder"]')).toHaveTextContent(
        '??',
      ),
    );
    const toast = await screen.findByTestId('board-classification-toast');
    expect(within(toast).getByText('Blunder')).toBeInTheDocument();
    expect(toast).toHaveTextContent('??');
    await waitFor(
      () => expect(screen.queryByTestId('board-classification-toast')).not.toBeInTheDocument(),
      { timeout: 4000 },
    );
  });

  it('re-evaluates at the deep analysis depth', async () => {
    const user = userEvent.setup();
    const engine = new FakeEngine((request) => ({ ...EVALUATION, depth: request.depth }));
    renderAnalysis(analysisPath({ fen: STARTING_FEN }), () => engine);

    expect(await screen.findByText('1. e4')).toBeInTheDocument();
    const deep = screen.getByRole('button', { name: 'Deep · depth 18' });
    expect(deep).toHaveAttribute('aria-pressed', 'false');
    await user.click(deep);

    expect(deep).toHaveAttribute('aria-pressed', 'true');
    await waitFor(() => expect(engine.calls).toHaveLength(2));
    expect(engine.calls[1]).toEqual({ fen: STARTING_FEN, depth: 18 });
    expect(await screen.findByText('Depth 18')).toBeInTheDocument();
  });

  it('shows engine failures and lets the user retry', async () => {
    const user = userEvent.setup();
    let attempts = 0;
    const engine = new FakeEngine(() => {
      attempts += 1;
      if (attempts === 1) throw new Error('Engine worker failed.');
      return EVALUATION;
    });
    renderAnalysis(analysisPath({ fen: STARTING_FEN }), () => engine);

    expect(await screen.findByText('Engine unavailable')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Engine worker failed.');
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('1. e4')).toBeInTheDocument();
    expect(engine.calls).toHaveLength(2);
  });

  it('handles checkmate without calling the engine', () => {
    const engine = new FakeEngine(() => EVALUATION);
    renderAnalysis(analysisPath({ fen: CHECKMATE_FEN }), () => engine);

    expect(screen.getByText('Checkmate · Black wins')).toBeInTheDocument();
    expect(
      screen.getByRole('img', { name: 'Chess analysis board at Starting position' }),
    ).toBeInTheDocument();
    expect(screen.getByText('No legal moves')).toBeInTheDocument();
    expect(
      screen.getByText('The game is over at this position. Undo or reset to keep exploring.'),
    ).toBeInTheDocument();
    expect(engine.calls).toHaveLength(0);
  });

  it('warns when the query FEN is invalid and shows the starting position', async () => {
    const engine = new FakeEngine(() => EVALUATION);
    renderAnalysis(analysisPath({ fen: 'not-a-fen', orientation: 'black' }), () => engine);

    expect(
      screen.getByText('That position could not be read. Showing the starting position instead.'),
    ).toBeInTheDocument();
    const board = screen.getByRole('group', {
      name: 'Chess analysis board at Starting position',
    });
    expect(board.querySelector('[data-square]')?.getAttribute('data-square')).toBe('h1');
    expect(await screen.findByText('1. e4')).toBeInTheDocument();
  });
});
