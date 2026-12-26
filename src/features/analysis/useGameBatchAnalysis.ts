import { useCallback, useEffect, useRef, useState } from 'react';
import {
  analyzeGameBatch,
  type BatchAnalysisProgress,
  type BatchAnalysisResult,
} from './batchAnalysis';
import { StockfishEngine } from './stockfishEngine';
import type { ClassificationThresholds, EngineClient } from './types';

export interface BatchAnalysisState {
  status: 'idle' | 'running' | 'complete';
  cancelling: boolean;
  depth: number | null;
  progress: BatchAnalysisProgress | null;
  result: BatchAnalysisResult | null;
  error: string | null;
}

export interface UseGameBatchAnalysisOptions {
  createEngine?: () => EngineClient;
  runBatchAnalysis?: typeof analyzeGameBatch;
  thresholds?: ClassificationThresholds;
}

const IDLE_STATE: BatchAnalysisState = {
  status: 'idle',
  cancelling: false,
  depth: null,
  progress: null,
  result: null,
  error: null,
};

function defaultCreateEngine(): EngineClient {
  return new StockfishEngine();
}

export function useGameBatchAnalysis(options: UseGameBatchAnalysisOptions = {}) {
  const {
    createEngine = defaultCreateEngine,
    runBatchAnalysis = analyzeGameBatch,
    thresholds,
  } = options;
  const [state, setState] = useState<BatchAnalysisState>(IDLE_STATE);
  const engineRef = useRef<EngineClient | null>(null);
  const controllerRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      controllerRef.current?.abort();
      controllerRef.current = null;
      engineRef.current?.dispose();
      engineRef.current = null;
    };
  }, []);

  const start = useCallback(
    async (gameIds: string[], depth: number, force = false): Promise<void> => {
      if (controllerRef.current) return;
      const controller = new AbortController();
      controllerRef.current = controller;
      setState({
        status: 'running',
        cancelling: false,
        depth,
        progress: null,
        result: null,
        error: null,
      });

      try {
        const engine = engineRef.current ?? createEngine();
        engineRef.current = engine;
        const result = await runBatchAnalysis({
          gameIds,
          engine,
          depth,
          force,
          thresholds,
          signal: controller.signal,
          onProgress: (progress) => {
            if (!mountedRef.current) return;
            setState((previous) =>
              previous.status === 'running' ? { ...previous, progress } : previous,
            );
          },
        });
        if (!mountedRef.current) return;
        setState({
          status: 'complete',
          cancelling: false,
          depth,
          progress: null,
          result,
          error: null,
        });
      } catch (error) {
        if (!mountedRef.current) return;
        setState({
          status: 'complete',
          cancelling: false,
          depth,
          progress: null,
          result: null,
          error: error instanceof Error ? error.message : 'Batch analysis failed.',
        });
      } finally {
        if (controllerRef.current === controller) {
          controllerRef.current = null;
        }
      }
    },
    [createEngine, runBatchAnalysis, thresholds],
  );

  const cancel = useCallback(() => {
    const controller = controllerRef.current;
    if (!controller) return;
    setState((previous) =>
      previous.status === 'running' ? { ...previous, cancelling: true } : previous,
    );
    controller.abort();
  }, []);

  const reset = useCallback(() => {
    if (controllerRef.current) return;
    setState(IDLE_STATE);
  }, []);

  return { state, start, cancel, reset };
}
