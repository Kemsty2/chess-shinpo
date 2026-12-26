import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { AnalyzeGameBatchOptions, BatchAnalysisResult } from './batchAnalysis';
import type { EngineClient } from './types';
import { useGameBatchAnalysis } from './useGameBatchAnalysis';

interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason?: unknown) => void;
}

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function fakeEngine() {
  const dispose = vi.fn();
  const engine: EngineClient = { evaluate: vi.fn(), dispose };
  return { engine, dispose };
}

function batchResult(overrides: Partial<BatchAnalysisResult> = {}): BatchAnalysisResult {
  return {
    total: 2,
    depth: 12,
    results: [
      { gameId: 'game-1', status: 'analyzed', error: null },
      { gameId: 'game-2', status: 'skipped', error: null },
    ],
    analyzed: 1,
    skipped: 1,
    failed: 0,
    cancelled: 0,
    notStarted: 0,
    interrupted: false,
    ...overrides,
  };
}

describe('useGameBatchAnalysis', () => {
  it('starts a batch, reports progress, completes, reuses the engine and resets', async () => {
    const { engine, dispose } = fakeEngine();
    const createEngine = vi.fn(() => engine);
    const firstRun = deferred<BatchAnalysisResult>();
    const secondRun = deferred<BatchAnalysisResult>();
    const captured: AnalyzeGameBatchOptions[] = [];
    const runBatchAnalysis = vi
      .fn()
      .mockImplementationOnce((options: AnalyzeGameBatchOptions) => {
        captured.push(options);
        return firstRun.promise;
      })
      .mockImplementationOnce((options: AnalyzeGameBatchOptions) => {
        captured.push(options);
        return secondRun.promise;
      });

    const thresholds = { excellent: 2, inaccuracy: 6, mistake: 16, miss: 26, blunder: 36 };
    const { result, unmount } = renderHook(() =>
      useGameBatchAnalysis({ createEngine, runBatchAnalysis, thresholds }),
    );

    expect(result.current.state).toMatchObject({
      status: 'idle',
      cancelling: false,
      depth: null,
      progress: null,
      result: null,
      error: null,
    });

    act(() => {
      void result.current.start(['game-1', 'game-2'], 12);
    });
    expect(result.current.state).toMatchObject({
      status: 'running',
      cancelling: false,
      depth: 12,
      progress: null,
      result: null,
      error: null,
    });
    expect(createEngine).toHaveBeenCalledTimes(1);
    expect(captured[0]).toMatchObject({
      gameIds: ['game-1', 'game-2'],
      depth: 12,
      force: false,
      thresholds,
      engines: [engine],
      concurrency: 1,
    });

    act(() => {
      captured[0]?.onProgress?.({
        total: 2,
        depth: 12,
        processed: 1,
        currentGameId: 'game-1',
        currentIndex: 0,
        currentCompletedMoves: 0,
        currentTotalMoves: 4,
        active: [{ gameId: 'game-1', index: 0, completedMoves: 0, totalMoves: 4 }],
        results: [{ gameId: 'game-2', status: 'skipped', error: null }],
      });
    });
    expect(result.current.state.progress).toMatchObject({
      processed: 1,
      currentGameId: 'game-1',
      currentTotalMoves: 4,
    });
    expect(result.current.state.status).toBe('running');

    const completed = batchResult();
    await act(async () => {
      firstRun.resolve(completed);
      await firstRun.promise;
    });
    await waitFor(() => expect(result.current.state.status).toBe('complete'));
    expect(result.current.state).toMatchObject({
      cancelling: false,
      depth: 12,
      progress: null,
      result: completed,
      error: null,
    });

    act(() => {
      void result.current.start(['game-2'], 18, true);
    });
    expect(createEngine).toHaveBeenCalledTimes(1);
    expect(captured[1]).toMatchObject({
      gameIds: ['game-2'],
      depth: 18,
      force: true,
      thresholds,
      engines: [engine],
      concurrency: 1,
    });
    await act(async () => {
      secondRun.resolve(batchResult({ total: 1, depth: 18, analyzed: 1, skipped: 0 }));
      await secondRun.promise;
    });
    await waitFor(() => expect(result.current.state.status).toBe('complete'));

    act(() => result.current.reset());
    expect(result.current.state).toMatchObject({ status: 'idle', result: null, depth: null });
    expect(dispose).not.toHaveBeenCalled();

    unmount();
    expect(dispose).toHaveBeenCalledTimes(1);
  });

  it('cancels a running batch and keeps the interrupted result', async () => {
    const { engine } = fakeEngine();
    const pending = deferred<BatchAnalysisResult>();
    let captured: AnalyzeGameBatchOptions | undefined;
    const runBatchAnalysis = vi.fn((options: AnalyzeGameBatchOptions) => {
      captured = options;
      return pending.promise;
    });
    const { result } = renderHook(() =>
      useGameBatchAnalysis({ createEngine: () => engine, runBatchAnalysis }),
    );

    act(() => {
      void result.current.start(['game-1', 'game-2'], 12);
    });
    act(() => {
      result.current.cancel();
    });
    expect(captured?.signal?.aborted).toBe(true);
    expect(result.current.state).toMatchObject({ status: 'running', cancelling: true });

    const stopped = batchResult({
      analyzed: 1,
      skipped: 0,
      cancelled: 1,
      notStarted: 1,
      interrupted: true,
      results: [{ gameId: 'game-1', status: 'cancelled', error: null }],
    });
    await act(async () => {
      pending.resolve(stopped);
      await pending.promise;
    });
    await waitFor(() => expect(result.current.state.status).toBe('complete'));
    expect(result.current.state).toMatchObject({
      cancelling: false,
      result: stopped,
      error: null,
    });
  });

  it('surfaces unexpected batch errors and engine creation failures', async () => {
    const { engine } = fakeEngine();
    const runBatchAnalysis = vi
      .fn()
      .mockRejectedValueOnce(new Error('database locked'))
      .mockRejectedValueOnce('not an error');
    const { result } = renderHook(() =>
      useGameBatchAnalysis({ createEngine: () => engine, runBatchAnalysis }),
    );

    await act(async () => {
      await result.current.start(['game-1'], 12);
    });
    expect(result.current.state).toMatchObject({
      status: 'complete',
      result: null,
      error: 'database locked',
    });

    await act(async () => {
      await result.current.start(['game-1'], 12);
    });
    expect(result.current.state).toMatchObject({
      status: 'complete',
      result: null,
      error: 'Batch analysis failed.',
    });

    const broken = renderHook(() =>
      useGameBatchAnalysis({
        createEngine: () => {
          throw new Error('worker blocked');
        },
        runBatchAnalysis,
      }),
    );
    await act(async () => {
      await broken.result.current.start(['game-1'], 12);
    });
    expect(broken.result.current.state).toMatchObject({
      status: 'complete',
      result: null,
      error: 'worker blocked',
    });
  });

  it('ignores a second start and reset while a batch is running', async () => {
    const { engine } = fakeEngine();
    const pending = deferred<BatchAnalysisResult>();
    const runBatchAnalysis = vi.fn(() => pending.promise);
    const { result } = renderHook(() =>
      useGameBatchAnalysis({ createEngine: () => engine, runBatchAnalysis }),
    );

    act(() => {
      void result.current.start(['game-1'], 12);
      void result.current.start(['game-2'], 18);
    });
    expect(runBatchAnalysis).toHaveBeenCalledTimes(1);
    expect(result.current.state.depth).toBe(12);

    act(() => result.current.reset());
    expect(result.current.state.status).toBe('running');
    expect(result.current.state.depth).toBe(12);

    await act(async () => {
      pending.resolve(batchResult());
      await pending.promise;
    });
    await waitFor(() => expect(result.current.state.status).toBe('complete'));
  });

  it('creates and reuses a worker pool for parallel batches', async () => {
    const firstEngine = fakeEngine();
    const secondEngine = fakeEngine();
    const thirdEngine = fakeEngine();
    const createEngine = vi
      .fn<() => EngineClient>()
      .mockReturnValueOnce(firstEngine.engine)
      .mockReturnValueOnce(secondEngine.engine)
      .mockReturnValueOnce(thirdEngine.engine);
    const pending = deferred<BatchAnalysisResult>();
    let captured: AnalyzeGameBatchOptions | undefined;
    const runBatchAnalysis = vi.fn((options: AnalyzeGameBatchOptions) => {
      captured = options;
      return pending.promise;
    });
    const { result, unmount } = renderHook(() =>
      useGameBatchAnalysis({ createEngine, runBatchAnalysis, concurrency: 3 }),
    );

    act(() => {
      void result.current.start(['game-1', 'game-2'], 12);
    });
    expect(createEngine).toHaveBeenCalledTimes(2);
    expect(captured).toMatchObject({
      engines: [firstEngine.engine, secondEngine.engine],
      concurrency: 2,
    });

    await act(async () => {
      pending.resolve(batchResult({ total: 2, analyzed: 2, skipped: 0 }));
      await pending.promise;
    });
    await waitFor(() => expect(result.current.state.status).toBe('complete'));

    act(() => {
      void result.current.start(['game-1', 'game-2', 'game-3'], 12);
    });
    expect(createEngine).toHaveBeenCalledTimes(3);
    expect(captured).toMatchObject({
      engines: [firstEngine.engine, secondEngine.engine, thirdEngine.engine],
      concurrency: 3,
    });
    await waitFor(() => expect(result.current.state.status).toBe('complete'));

    unmount();
    expect(firstEngine.dispose).toHaveBeenCalledTimes(1);
    expect(secondEngine.dispose).toHaveBeenCalledTimes(1);
    expect(thirdEngine.dispose).toHaveBeenCalledTimes(1);
  });

  it('aborts and disposes the engine on unmount without updating state after unmount', async () => {
    const { engine, dispose } = fakeEngine();
    const pending = deferred<BatchAnalysisResult>();
    let captured: AnalyzeGameBatchOptions | undefined;
    const runBatchAnalysis = vi.fn((options: AnalyzeGameBatchOptions) => {
      captured = options;
      return pending.promise;
    });
    const { result, unmount } = renderHook(() =>
      useGameBatchAnalysis({ createEngine: () => engine, runBatchAnalysis }),
    );

    act(() => {
      void result.current.start(['game-1'], 12);
    });
    unmount();
    expect(captured?.signal?.aborted).toBe(true);
    expect(dispose).toHaveBeenCalledTimes(1);

    expect(() =>
      captured?.onProgress?.({
        total: 1,
        depth: 12,
        processed: 0,
        currentGameId: 'game-1',
        currentIndex: 0,
        currentCompletedMoves: 1,
        currentTotalMoves: 4,
        active: [],
        results: [],
      }),
    ).not.toThrow();

    await act(async () => {
      pending.resolve(batchResult());
      await pending.promise;
    });
  });
});
