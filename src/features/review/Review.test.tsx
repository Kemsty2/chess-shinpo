import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { MoveEvalEntity } from '../../db/database';
import { EvalBar } from './EvalBar';
import { EvalChart } from './EvalChart';
import { LineViewer } from './LineViewer';
import { MistakeCard } from './MistakeCard';

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

function move(overrides: Partial<MoveEvalEntity> = {}): MoveEvalEntity {
  return {
    gameId: 'game-1',
    ply: 1,
    moveNumber: 1,
    color: 'w',
    san: 'e4',
    uci: 'e2e4',
    from: 'e2',
    to: 'e4',
    fenBefore: START_FEN,
    fenAfter: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
    evalBefore: { type: 'cp', value: 20 },
    evalAfter: { type: 'cp', value: -20 },
    bestMove: 'e2e4',
    bestMoveSan: 'e4',
    bestLine: ['e2e4', 'e7e5'],
    playedBest: true,
    moverWinPercentBefore: 52,
    moverWinPercentAfter: 52,
    winPercentDrop: 0,
    cpLoss: 0,
    classification: 'best',
    tags: [],
    depth: 12,
    ...overrides,
  };
}

describe('EvalBar', () => {
  it('renders unavailable state, scores and side-to-move perspective', () => {
    const { rerender } = render(<EvalBar score={null} />);
    expect(screen.getByRole('img', { name: 'Evaluation unavailable' })).toBeInTheDocument();
    expect(screen.getByText('—')).toBeInTheDocument();

    rerender(<EvalBar score={{ type: 'cp', value: 100 }} sideToMove="w" />);
    expect(
      screen.getByRole('img', { name: /Evaluation \+1\.00, \d+% for White/ }),
    ).toBeInTheDocument();
    expect(screen.getByText('+1.00')).toBeInTheDocument();

    rerender(<EvalBar score={{ type: 'mate', value: 2 }} sideToMove="b" />);
    expect(screen.getByRole('img', { name: 'Evaluation -M2, 0% for White' })).toBeInTheDocument();
  });
});

describe('EvalChart', () => {
  it('renders the chart, scrubs plies and activates mistake markers', () => {
    const onSelectPly = vi.fn();
    const moves = [
      move({ ply: 1, moveNumber: 1, color: 'w', classification: 'best' }),
      move({
        ply: 2,
        moveNumber: 1,
        color: 'b',
        san: 'e5',
        classification: 'inaccuracy',
        evalAfter: { type: 'cp', value: -120 },
      }),
      move({
        ply: 3,
        moveNumber: 2,
        color: 'w',
        san: 'Nf3',
        classification: 'blunder',
        evalAfter: { type: 'cp', value: 200 },
      }),
    ];

    const { container } = render(
      <EvalChart
        moves={moves}
        totalMoves={4}
        currentPly={2}
        userColor="w"
        onSelectPly={onSelectPly}
      />,
    );

    expect(
      screen.getByRole('img', { name: 'Evaluation chart across 4 plies' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('table', { name: 'Evaluation by ply' })).toBeInTheDocument();
    const slider = screen.getByRole('slider', { name: 'Review ply' });
    expect(slider).toHaveValue('2');

    fireEvent.change(slider, { target: { value: '3' } });
    expect(onSelectPly).toHaveBeenCalledWith(3);

    expect(container.querySelector('[data-mistake-ply="2"]')).toBeNull();
    const marker = screen.getByRole('button', { name: 'Jump to blunder on ply 3' });
    fireEvent.click(marker);
    expect(onSelectPly).toHaveBeenCalledTimes(2);
    expect(onSelectPly).toHaveBeenLastCalledWith(3);

    fireEvent.keyDown(marker, { key: 'Enter' });
    expect(onSelectPly).toHaveBeenCalledTimes(3);
    fireEvent.keyDown(marker, { key: ' ' });
    expect(onSelectPly).toHaveBeenCalledTimes(4);
    fireEvent.keyDown(marker, { key: 'a' });
    expect(onSelectPly).toHaveBeenCalledTimes(4);
  });

  it('handles a chart without moves or markers', () => {
    const { container } = render(
      <EvalChart moves={[]} totalMoves={1} currentPly={0} onSelectPly={vi.fn()} />,
    );
    expect(screen.getByRole('img', { name: 'Evaluation chart across 1 ply' })).toBeInTheDocument();
    expect(container.querySelectorAll('[data-mistake-ply]')).toHaveLength(0);
  });
});

describe('MistakeCard', () => {
  it('shows severity, move, explanation, tags and handles Show on board', async () => {
    const user = userEvent.setup();
    const onShow = vi.fn();
    const blunder = move({
      ply: 9,
      moveNumber: 5,
      color: 'w',
      san: 'Bxf7+',
      classification: 'blunder',
      tags: ['missed_capture'],
      bestMoveSan: 'd4',
      bestMove: 'd2d4',
      winPercentDrop: 42.4,
    });

    render(<MistakeCard move={blunder} selected onShowOnBoard={onShow} />);

    expect(screen.getByText('Blunder')).toBeInTheDocument();
    expect(screen.getByText('5. Bxf7+??')).toBeInTheDocument();
    expect(screen.getByText('A capture was available — best was 5. d4.')).toBeInTheDocument();
    expect(screen.getByText('Missed capture')).toBeInTheDocument();
    expect(screen.getByText('Lost 42% win chance')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Show on board' }));
    expect(onShow).toHaveBeenCalledWith(blunder);
  });

  it('renders a missed win with the miss label and mark', () => {
    const miss = move({
      ply: 7,
      moveNumber: 4,
      color: 'w',
      san: 'Qh5',
      classification: 'miss',
      tags: ['missed_mate'],
      bestMoveSan: 'Qxf7#',
      bestMove: 'd1f3',
      winPercentDrop: 55,
    });
    render(<MistakeCard move={miss} onShowOnBoard={vi.fn()} />);
    expect(screen.getByText('Miss')).toBeInTheDocument();
    expect(screen.getByText('4. Qh5×')).toBeInTheDocument();
  });

  it('renders nothing for non-severe moves', () => {
    const { container } = render(
      <MistakeCard move={move({ classification: 'best' })} onShowOnBoard={vi.fn()} />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});

describe('LineViewer', () => {
  it('renders numbered SAN tokens and reports selections', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    const onClear = vi.fn();
    render(
      <LineViewer
        fenBefore={START_FEN}
        line={['e2e4', 'e7e5', 'g1f3']}
        activeIndex={1}
        onSelect={onSelect}
        onClear={onClear}
      />,
    );

    expect(screen.getByText('Best line')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'e4' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'e5' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Nf3' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByText('2.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'e4' }));
    expect(onSelect).toHaveBeenCalledWith(0, expect.objectContaining({ san: 'e4', uci: 'e2e4' }));

    await user.click(screen.getByRole('button', { name: 'Back to game' }));
    expect(onClear).toHaveBeenCalledTimes(1);
  });

  it('labels a line that starts with Black and renders nothing for invalid lines', () => {
    const { rerender, container } = render(
      <LineViewer
        fenBefore="rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1"
        line={['e7e5']}
      />,
    );
    expect(screen.getByText('1...')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'e5' })).toBeInTheDocument();

    rerender(<LineViewer fenBefore={START_FEN} line={['bad']} />);
    expect(container).toBeEmptyDOMElement();
  });
});
