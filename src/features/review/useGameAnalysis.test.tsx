import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { AnalyzeGameOptions } from '../analysis/analyzeGame';
import { analyzeGame } from '../analysis/analyzeGame';
import type { EngineClient } from '../analysis/types';
import { useGameAnalysis } from './useGameAnalysis';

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
  const engine: EngineClient = {
    evaluate: vi.fn(),
    dispose,
  };
  return { engine, dispose };
}

describe('useGameAnalysis', () => {
  it('starts analysis, reports progress, reuses the engine and resets state', async () => {
    const { engine } = fakeEngine();
    const createEngine = vi.fn(() => engine);
    const firstRun = deferred<unknown>();
    const secondRun = deferred<unknown>();
    let captured: AnalyzeGameOptions | undefined;
    const runAnalysis = vi
      .fn()
      .mockImplementationOnce((options: AnalyzeGameOptions) => {
        captured = options;
        return firstRun.promise;
      })
      .mockImplementationOnce((options: AnalyzeGameOptions) => {
        captured = options;
        return secondRun.promise;
      }) as unknown as typeof analyzeGame;

    const { result } = renderHook(() =>
      useGameAnalysis({ gameId: 'game-1', createEngine, runAnalysis }),
    );

    act(() => {
      void result.current.analyze(12);
    });
    expect(result.current.state).toMatchObject({
      running: true,
      cancelling: false,
      depth: 12,
      progress: null,
      error: null,
    });
    expect(createEngine).toHaveBeenCalledTimes(1);
    expect(captured).toMatchObject({ gameId: 'game-1', depth: 12, force: false, engine });

    act(() => {
      captured?.onProgress?.({
        gameId: 'game-1',
        completedMoves: 2,
        totalMoves: 4,
        ply: 2,
        classification: 'best',
      });
    });
    expect(result.current.state.progress?.completedMoves).toBe(2);

    await act(async () => {
      firstRun.resolve({});
      await firstRun.promise;
    });
    await waitFor(() => expect(result.current.state.running).toBe(false));
    expect(result.current.state).toMatchObject({ progress: null, error: null });

    act(() => {
      void result.current.analyze(18, true);
    });
    expect(createEngine).toHaveBeenCalledTimes(1);
    expect(captured).toMatchObject({ gameId: 'game-1', depth: 18, force: true });
    await act(async () => {
      secondRun.resolve({});
      await secondRun.promise;
    });
    await waitFor(() => expect(result.current.state.running).toBe(false));
  });

  it('forwards custom classification thresholds to the analysis run', async () => {
    const { engine } = fakeEngine();
    let captured: AnalyzeGameOptions | undefined;
    const runAnalysis = vi.fn((options: AnalyzeGameOptions) => {
      captured = options;
      return Promise.resolve({});
    }) as unknown as typeof analyzeGame;
    const thresholds = { excellent: 2, inaccuracy: 6, mistake: 16, miss: 26, blunder: 36 };
    const { result } = renderHook(() =>
      useGameAnalysis({ gameId: 'game-1', createEngine: () => engine, runAnalysis, thresholds }),
    );

    await act(async () => {
      await result.current.analyze(12);
    });
    expect(captured?.thresholds).toEqual(thresholds);
  });

  it('ignores a second start while one analysis is running', async () => {
    const { engine } = fakeEngine();
    const pending = deferred<unknown>();
    const runAnalysis = vi.fn(() => pending.promise) as unknown as typeof analyzeGame;
    const { result } = renderHook(() =>
      useGameAnalysis({ gameId: 'game-1', createEngine: () => engine, runAnalysis }),
    );

    act(() => {
      void result.current.analyze(12);
      void result.current.analyze(18);
    });

    expect(runAnalysis).toHaveBeenCalledTimes(1);
    await act(async () => {
      pending.resolve({});
      await pending.promise;
    });
  });

  it('cancels a running analysis and resets without an error', async () => {
    const { engine } = fakeEngine();
    const pending = deferred<unknown>();
    let captured: AnalyzeGameOptions | undefined;
    const runAnalysis = vi.fn((options: AnalyzeGameOptions) => {
      captured = options;
      return pending.promise;
    }) as unknown as typeof analyzeGame;
    const { result } = renderHook(() =>
      useGameAnalysis({ gameId: 'game-1', createEngine: () => engine, runAnalysis }),
    );

    act(() => {
      void result.current.analyze(12);
    });
    act(() => {
      result.current.cancel();
    });
    expect(captured?.signal?.aborted).toBe(true);
    expect(result.current.state.cancelling).toBe(true);

    await act(async () => {
      pending.reject(new DOMException('The operation was aborted.', 'AbortError'));
      await pending.promise.catch(() => {});
    });
    await waitFor(() => expect(result.current.state.running).toBe(false));
    expect(result.current.state).toMatchObject({ cancelling: false, error: null, progress: null });
  });

  it('surfaces engine failures and createEngine failures', async () => {
    const { engine } = fakeEngine();
    const runAnalysis = vi
      .fn()
      .mockRejectedValueOnce(new Error('engine broke'))
      .mockRejectedValueOnce('not an error') as unknown as typeof analyzeGame;
    const { result } = renderHook(() =>
      useGameAnalysis({ gameId: 'game-1', createEngine: () => engine, runAnalysis }),
    );

    await act(async () => {
      await result.current.analyze(12);
    });
    expect(result.current.state).toMatchObject({ running: false, error: 'engine broke' });

    await act(async () => {
      await result.current.analyze(12);
    });
    expect(result.current.state).toMatchObject({ running: false, error: 'Analysis failed.' });

    const broken = renderHook(() =>
      useGameAnalysis({
        gameId: 'game-1',
        createEngine: () => {
          throw new Error('worker blocked');
        },
        runAnalysis,
      }),
    );
    await act(async () => {
      await broken.result.current.analyze(12);
    });
    expect(broken.result.current.state).toMatchObject({
      running: false,
      error: 'worker blocked',
    });
  });

  it('aborts and disposes the engine on unmount', async () => {
    const { engine, dispose } = fakeEngine();
    const pending = deferred<unknown>();
    let captured: AnalyzeGameOptions | undefined;
    const runAnalysis = vi.fn((options: AnalyzeGameOptions) => {
      captured = options;
      return pending.promise;
    }) as unknown as typeof analyzeGame;
    const { result, unmount } = renderHook(() =>
      useGameAnalysis({ gameId: 'game-1', createEngine: () => engine, runAnalysis }),
    );

    act(() => {
      void result.current.analyze(12);
    });
    unmount();
    expect(captured?.signal?.aborted).toBe(true);
    expect(dispose).toHaveBeenCalledTimes(1);
  });

  it('does not update state after an unmounted analysis settles', async () => {
    const { engine } = fakeEngine();
    const pending = deferred<unknown>();
    const runAnalysis = vi.fn(() => pending.promise) as unknown as typeof analyzeGame;
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { result, unmount } = renderHook(() =>
      useGameAnalysis({ gameId: 'game-1', createEngine: () => engine, runAnalysis }),
    );

    act(() => {
      void result.current.analyze(12);
    });
    unmount();
    await act(async () => {
      pending.resolve({});
      await pending.promise;
    });
    expect(consoleError).not.toHaveBeenCalled();
  });
});
