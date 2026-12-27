import { useCallback, useEffect, useRef, useState } from 'react';
import { t } from '../../i18n';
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
  /** Max games analyzed in parallel (defaults to 1). */
  concurrency?: number;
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
    concurrency = 1,
  } = options;
  const [state, setState] = useState<BatchAnalysisState>(IDLE_STATE);
  const enginesRef = useRef<EngineClient[]>([]);
  const controllerRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      controllerRef.current?.abort();
      controllerRef.current = null;
      for (const engine of enginesRef.current) {
        engine.dispose();
      }
      enginesRef.current = [];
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
        const workerCount = Math.max(1, Math.min(concurrency, gameIds.length || 1));
        while (enginesRef.current.length < workerCount) {
          enginesRef.current.push(createEngine());
        }
        const engines = enginesRef.current.slice(0, workerCount);
        const result = await runBatchAnalysis({
          gameIds,
          engines,
          concurrency: workerCount,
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
          error: error instanceof Error ? error.message : t('games.batch.errorFallback'),
        });
      } finally {
        if (controllerRef.current === controller) {
          controllerRef.current = null;
        }
      }
    },
    [concurrency, createEngine, runBatchAnalysis, thresholds],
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
