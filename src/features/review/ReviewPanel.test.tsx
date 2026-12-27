import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { AnalysisEntity, MoveEvalEntity } from '../../db/database';
import { parsePgn } from '../games/pgn';
import { ReviewPanel, type ReviewPanelProps } from './ReviewPanel';
import type { AnalysisRunState } from './useGameAnalysis';

const PARSED = parsePgn('[Event "Test"]\n\n1. e4 e5 2. Nf3 Nc6 *');
const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

function analysis(overrides: Partial<AnalysisEntity> = {}): AnalysisEntity {
  return {
    gameId: 'game-1',
    depth: 12,
    thresholds: { excellent: 2, inaccuracy: 10, mistake: 20, miss: 25, blunder: 30 },
    status: 'done',
    totalMoves: 4,
    analyzedMoves: 4,
    accuracy: 88.5,
    averageCpLoss: 34,
    counts: {
      brilliant: 0,
      great: 0,
      tricky: 0,
      best: 1,
      excellent: 0,
      good: 1,
      book: 0,
      inaccuracy: 1,
      mistake: 0,
      miss: 0,
      blunder: 1,
    },
    error: null,
    createdAt: 1000,
    updatedAt: 2000,
    completedAt: 2000,
    ...overrides,
  };
}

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
    fenAfter: START_FEN,
    evalBefore: { type: 'cp', value: 20 },
    evalAfter: { type: 'cp', value: -20 },
    bestMove: 'e2e4',
    bestMoveSan: 'e4',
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

function runState(overrides: Partial<AnalysisRunState> = {}): AnalysisRunState {
  return {
    running: false,
    cancelling: false,
    depth: null,
    progress: null,
    error: null,
    ...overrides,
  };
}

function renderPanel(overrides: Partial<ReviewPanelProps> = {}) {
  const props: ReviewPanelProps = {
    parsed: PARSED,
    userColor: 'w',
    analysis: null,
    moveEvals: [],
    runState: runState(),
    currentPly: 0,
    onSelectPly: vi.fn(),
    onAnalyze: vi.fn(),
    onCancel: vi.fn(),
    onOpenMistakes: vi.fn(),
    onOpenMoves: vi.fn(),
    onPractice: vi.fn(),
    onAnalyzeAnother: vi.fn(),
    ...overrides,
  };
  return { ...render(<ReviewPanel {...props} />), props };
}

describe('ReviewPanel', () => {
  it('offers a depth selector and starts analysis', async () => {
    const user = userEvent.setup();
    const { props } = renderPanel();

    expect(screen.getByRole('heading', { name: 'Analyze this game' })).toBeInTheDocument();
    const quick = screen.getByRole('button', { name: 'Quick · depth 12' });
    const deep = screen.getByRole('button', { name: 'Deep · depth 18' });
    expect(quick).toHaveAttribute('aria-pressed', 'true');
    expect(deep).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByText('Balanced — most games finish in seconds.')).toBeInTheDocument();

    await user.click(deep);
    expect(deep).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Slower and sharper — best for key games.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Analyze game/ }));
    expect(props.onAnalyze).toHaveBeenCalledWith(18);
  });

  it('uses the saved default depth when no analysis exists yet', async () => {
    const user = userEvent.setup();
    const { props } = renderPanel({ defaultDepth: 18 });

    const deep = screen.getByRole('button', { name: 'Deep · depth 18' });
    expect(deep).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Quick · depth 12' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    await user.click(screen.getByRole('button', { name: /Analyze game/ }));
    expect(props.onAnalyze).toHaveBeenCalledWith(18);
  });

  it('shows progress, partial results and cancels a running analysis', async () => {
    const user = userEvent.setup();
    const onCancel = vi.fn();
    const { props } = renderPanel({
      moveEvals: [
        move({ ply: 1, classification: 'best' }),
        move({ ply: 2, moveNumber: 1, color: 'b', san: 'e5', classification: 'blunder' }),
      ],
      runState: runState({
        running: true,
        depth: 12,
        progress: {
          gameId: 'game-1',
          completedMoves: 1,
          totalMoves: 4,
          ply: 1,
          classification: 'best',
        },
      }),
      onCancel,
    });

    expect(screen.getByText('Analyzing game…')).toBeInTheDocument();
    expect(screen.getByText('1 / 4')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Analysis progress' })).toHaveAttribute(
      'aria-valuenow',
      '25',
    );
    expect(screen.getByText('Analyzing move 1 of 4 at depth 12.')).toBeInTheDocument();
    expect(screen.queryByText('Your mistakes so far')).not.toBeInTheDocument();
    expect(screen.queryByText('1... e5??')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Cancel analysis' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(props.onAnalyze).not.toHaveBeenCalled();
  });

  it('shows preparing and cancelling copy before the first move', () => {
    const { rerender } = render(
      <ReviewPanel
        parsed={PARSED}
        userColor="w"
        analysis={null}
        moveEvals={[]}
        runState={runState({ running: true, depth: 18 })}
        currentPly={0}
        onSelectPly={vi.fn()}
        onAnalyze={vi.fn()}
        onCancel={vi.fn()}
        onOpenMistakes={vi.fn()}
        onOpenMoves={vi.fn()}
        onPractice={vi.fn()}
        onAnalyzeAnother={vi.fn()}
      />,
    );
    expect(screen.getByText('Preparing analysis at depth 18…')).toBeInTheDocument();
    expect(screen.getByText('0 / 4')).toBeInTheDocument();

    rerender(
      <ReviewPanel
        parsed={PARSED}
        userColor="w"
        analysis={null}
        moveEvals={[]}
        runState={runState({ running: true, cancelling: true, depth: 18 })}
        currentPly={0}
        onSelectPly={vi.fn()}
        onAnalyze={vi.fn()}
        onCancel={vi.fn()}
        onOpenMistakes={vi.fn()}
        onOpenMoves={vi.fn()}
        onPractice={vi.fn()}
        onAnalyzeAnother={vi.fn()}
      />,
    );
    expect(screen.getByText('Cancelling analysis…')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancel analysis' })).toBeDisabled();
  });

  it('shows a failed state and retries at the previous depth', async () => {
    const user = userEvent.setup();
    const { props } = renderPanel({
      analysis: analysis({ status: 'failed', error: 'engine stopped', depth: 10 }),
      runState: runState({ error: 'engine stopped', depth: 10 }),
    });

    expect(screen.getByRole('alert')).toHaveTextContent('Analysis failed');
    expect(screen.getByText('engine stopped')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(props.onAnalyze).toHaveBeenCalledWith(10);
  });

  it('shows the failed state from stored analysis error and falls back to retry depth', () => {
    renderPanel({
      analysis: analysis({ status: 'failed', error: null }),
      runState: runState(),
    });
    expect(screen.getByRole('alert')).toHaveTextContent(
      'The engine could not finish this game. Check your connection and try again.',
    );
  });

  it('shows paused progress and resumes at the stored depth', async () => {
    const user = userEvent.setup();
    const { props } = renderPanel({
      analysis: analysis({
        status: 'cancelled',
        analyzedMoves: 2,
        totalMoves: 4,
        completedAt: null,
      }),
    });

    expect(screen.getByRole('heading', { name: 'Analysis paused' })).toBeInTheDocument();
    expect(screen.getByText(/Analyzed 2 of 4 moves at depth 12/)).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Analysis progress' })).toHaveAttribute(
      'aria-valuenow',
      '50',
    );
    await user.click(screen.getByRole('button', { name: 'Resume analysis' }));
    expect(props.onAnalyze).toHaveBeenCalledWith(12);
  });

  it('shows user-only stats, chart and top mistakes sorted by win chance lost', () => {
    const moves = [
      move({ ply: 1, classification: 'best' }),
      move({
        ply: 2,
        moveNumber: 1,
        color: 'b',
        classification: 'inaccuracy',
        winPercentDrop: 12,
        bestMoveSan: 'e5',
      }),
      move({
        ply: 3,
        moveNumber: 2,
        color: 'w',
        san: 'Nf3',
        classification: 'mistake',
        winPercentDrop: 24,
        evalBefore: { type: 'cp', value: 100 },
        evalAfter: { type: 'cp', value: -40 },
        bestMoveSan: 'd4',
      }),
      move({
        ply: 4,
        moveNumber: 2,
        color: 'b',
        san: 'Nc6',
        classification: 'blunder',
        winPercentDrop: 45,
        bestMoveSan: 'd5',
      }),
      move({
        ply: 5,
        moveNumber: 3,
        color: 'w',
        san: 'Bb5',
        classification: 'inaccuracy',
        winPercentDrop: 11,
        evalBefore: { type: 'cp', value: 40 },
        evalAfter: { type: 'cp', value: 20 },
        bestMoveSan: 'a3',
      }),
    ];
    const parsedFive = parsePgn('[Event "Test"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bb5 *');
    const { props } = renderPanel({
      parsed: parsedFive,
      analysis: analysis({ totalMoves: 5, analyzedMoves: 5 }),
      moveEvals: moves,
      currentPly: 2,
    });

    const summary = screen.getByLabelText('Your analysis summary');
    expect(within(summary).getByText('71.6%')).toBeInTheDocument();
    expect(within(summary).getByText('Your accuracy')).toBeInTheDocument();
    expect(within(summary).getByText('Your mistakes')).toBeInTheDocument();
    expect(within(summary).getByText('2')).toBeInTheDocument();
    expect(within(summary).getByText('Your blunders')).toBeInTheDocument();
    expect(within(summary).getByText('0')).toBeInTheDocument();
    expect(screen.getByText('Your moves at depth 12')).toBeInTheDocument();
    const breakdown = screen.getByRole('list', { name: 'Move classification breakdown' });
    expect(within(breakdown).getByText('1 best')).toBeInTheDocument();
    expect(within(breakdown).getByText('1 inaccuracy')).toBeInTheDocument();
    expect(within(breakdown).getByText('1 mistake')).toBeInTheDocument();
    expect(within(breakdown).getByText('0 blunders')).toBeInTheDocument();
    expect(
      screen.getByRole('img', { name: 'Evaluation chart across 5 plies' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Your key mistakes' })).toBeInTheDocument();
    expect(screen.getByText('2. Nf3?!')).toBeInTheDocument();
    expect(screen.getByText('3. Bb5?')).toBeInTheDocument();
    expect(screen.queryByText('2... Nc6??')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /All / })).not.toBeInTheDocument();
    expect(props.onOpenMistakes).not.toHaveBeenCalled();
  });

  it('shows an All button when the user has more than three mistakes', async () => {
    const user = userEvent.setup();
    const parsed = parsePgn(
      '[Event "Test"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 6. Re1 b5 *',
    );
    const moves = [1, 3, 5, 7, 9, 11].map((ply) =>
      move({
        ply,
        moveNumber: Math.ceil(ply / 2),
        color: 'w',
        classification: 'mistake',
        winPercentDrop: 20 + ply,
      }),
    );
    const { props } = renderPanel({
      parsed,
      analysis: analysis({ totalMoves: 12, analyzedMoves: 12 }),
      moveEvals: moves,
    });

    expect(screen.getByRole('heading', { name: 'Your key mistakes' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'All 6' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'All 6' }));
    expect(props.onOpenMistakes).toHaveBeenCalledTimes(1);
  });

  it('shows a clean-game success state and opens the move list', async () => {
    const user = userEvent.setup();
    const { props } = renderPanel({
      analysis: analysis({
        accuracy: 96.2,
        counts: {
          brilliant: 0,
          great: 0,
          tricky: 0,
          best: 3,
          excellent: 0,
          good: 1,
          book: 0,
          inaccuracy: 0,
          mistake: 0,
          miss: 0,
          blunder: 0,
        },
      }),
      moveEvals: [move({ ply: 1, classification: 'best' })],
    });

    expect(screen.getByText('Clean game — 0 mistakes')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Review moves' }));
    expect(props.onOpenMoves).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('button', { name: 'Analyze another game' }));
    expect(props.onAnalyzeAnother).toHaveBeenCalledTimes(1);
  });

  it('offers practice and another-game actions when the user has puzzle candidates', async () => {
    const user = userEvent.setup();
    const { props } = renderPanel({
      parsed: parsePgn('[Event "Test"]\n\n1. e4 e5 *'),
      userColor: 'w',
      analysis: analysis({ totalMoves: 2, analyzedMoves: 2 }),
      moveEvals: [
        move({
          ply: 1,
          classification: 'blunder',
          uci: 'e2e4',
          san: 'e4',
          bestMove: 'd2d4',
          bestMoveSan: 'd4',
        }),
        move({ ply: 2, moveNumber: 1, color: 'b', san: 'e5', classification: 'best' }),
      ],
    });

    expect(
      screen.getByRole('heading', { name: 'Turn these mistakes into practice' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'Your severe mistake from this game is now a scheduled puzzle in Practice, grouped by theme.',
      ),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Practice these mistakes' }));
    expect(props.onPractice).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('button', { name: 'Analyze another game' }));
    expect(props.onAnalyzeAnother).toHaveBeenCalledTimes(1);
  });

  it('does not claim opponent-only mistakes became puzzles', () => {
    renderPanel({
      parsed: parsePgn('[Event "Test"]\n\n1. e4 e5 *'),
      userColor: 'w',
      analysis: analysis({ totalMoves: 2, analyzedMoves: 2 }),
      moveEvals: [
        move({ ply: 1, classification: 'best' }),
        move({
          ply: 2,
          moveNumber: 1,
          color: 'b',
          san: 'e5',
          classification: 'blunder',
          bestMove: 'd7d5',
          bestMoveSan: 'd5',
        }),
      ],
    });

    expect(
      screen.queryByRole('heading', { name: 'Turn these mistakes into practice' }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Analyze another game' })).toBeInTheDocument();
  });
});
