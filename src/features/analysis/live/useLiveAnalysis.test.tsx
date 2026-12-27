import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { FakeEngine } from '../../../test/fixtures/analysis';
import type { EngineClient, EngineEvaluation } from '../types';
import { STARTING_FEN } from './liveParams';
import { useLiveAnalysis } from './useLiveAnalysis';

const CHECKMATE_FEN = 'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3';
const EVALUATION: EngineEvaluation = {
  score: { type: 'cp', value: 42 },
  bestMove: 'e2e4',
  pv: ['e2e4', 'e7e5'],
  depth: 12,
};

describe('useLiveAnalysis', () => {
  it('evaluates the current position and disposes the engine on unmount', async () => {
    const engine = new FakeEngine(() => EVALUATION);
    const onEvaluation = vi.fn();
    const { result, unmount } = renderHook(() =>
      useLiveAnalysis({
        fen: STARTING_FEN,
        depth: 12,
        createEngine: () => engine,
        onEvaluation,
      }),
    );

    expect(result.current.status).toBe('analyzing');
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.evaluation).toMatchObject({ bestMove: 'e2e4', depth: 12 });
    expect(engine.calls).toEqual([{ fen: STARTING_FEN, depth: 12 }]);
    expect(onEvaluation).toHaveBeenCalledWith(
      STARTING_FEN,
      12,
      expect.objectContaining({ bestMove: 'e2e4' }),
    );

    unmount();
    expect(engine.disposed).toBe(true);
  });

  it('resolves invalid and terminal positions without an engine call', () => {
    const createEngine = vi.fn(() => new FakeEngine());
    const invalid = renderHook(() => useLiveAnalysis({ fen: 'bad', depth: 12, createEngine }));
    expect(invalid.result.current).toMatchObject({
      status: 'error',
      error: 'This position is not valid.',
    });
    invalid.unmount();

    const terminal = renderHook(() =>
      useLiveAnalysis({ fen: CHECKMATE_FEN, depth: 12, createEngine }),
    );
    expect(terminal.result.current.status).toBe('ready');
    expect(terminal.result.current.evaluation).toMatchObject({
      score: { type: 'mate', value: 0 },
      bestMove: null,
    });
    expect(createEngine).not.toHaveBeenCalled();
  });

  it('reports engine failures and retries the same position', async () => {
    let calls = 0;
    const engine = new FakeEngine(() => {
      calls += 1;
      if (calls === 1) throw new Error('worker crashed');
      return EVALUATION;
    });
    const { result } = renderHook(() =>
      useLiveAnalysis({ fen: STARTING_FEN, depth: 12, createEngine: () => engine }),
    );

    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(result.current.error).toBe('worker crashed');

    act(() => result.current.retry());
    expect(result.current.status).toBe('analyzing');
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.evaluation?.bestMove).toBe('e2e4');
    expect(engine.calls).toHaveLength(2);
  });

  it('cancels the previous request when the position changes', async () => {
    const resolvers: Array<(value: EngineEvaluation) => void> = [];
    const signals: AbortSignal[] = [];
    const engine: EngineClient = {
      evaluate: vi.fn((request) => {
        if (request.signal) signals.push(request.signal);
        return new Promise<EngineEvaluation>((resolve) => {
          resolvers.push(resolve);
        });
      }),
      dispose: vi.fn(),
    };
    const nextFen = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
    const { result, rerender } = renderHook(
      ({ fen }) => useLiveAnalysis({ fen, depth: 12, createEngine: () => engine }),
      { initialProps: { fen: STARTING_FEN } },
    );

    await waitFor(() => expect(resolvers).toHaveLength(1));
    rerender({ fen: nextFen });
    expect(signals[0]?.aborted).toBe(true);
    expect(result.current.status).toBe('analyzing');
    await waitFor(() => expect(resolvers).toHaveLength(2));

    resolvers[0]?.(EVALUATION);
    resolvers[1]?.({
      ...EVALUATION,
      score: { type: 'cp', value: -35 },
      bestMove: 'e7e5',
      pv: ['e7e5'],
    });
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.evaluation?.bestMove).toBe('e7e5');
  });
});
