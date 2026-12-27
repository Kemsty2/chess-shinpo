import { useCallback, useEffect, useRef, useState } from 'react';
import { t } from '../../i18n';
import { isAbortError } from '../../lib/abort';
import { analyzeGame, type AnalysisProgress } from '../analysis/analyzeGame';
import { StockfishEngine } from '../analysis/stockfishEngine';
import type { ClassificationThresholds, EngineClient } from '../analysis/types';

export interface AnalysisRunState {
  running: boolean;
  cancelling: boolean;
  depth: number | null;
  progress: AnalysisProgress | null;
  error: string | null;
}

export interface UseGameAnalysisOptions {
  gameId: string;
  createEngine?: () => EngineClient;
  runAnalysis?: typeof analyzeGame;
  thresholds?: ClassificationThresholds;
}

const IDLE_STATE: AnalysisRunState = {
  running: false,
  cancelling: false,
  depth: null,
  progress: null,
  error: null,
};

function defaultCreateEngine(): EngineClient {
  return new StockfishEngine();
}

export function useGameAnalysis(options: UseGameAnalysisOptions) {
  const {
    gameId,
    createEngine = defaultCreateEngine,
    runAnalysis = analyzeGame,
    thresholds,
  } = options;
  const [state, setState] = useState<AnalysisRunState>(IDLE_STATE);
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

  const analyze = useCallback(
    async (depth: number, force = false): Promise<void> => {
      if (controllerRef.current) return;
      const controller = new AbortController();
      controllerRef.current = controller;
      setState({ running: true, cancelling: false, depth, progress: null, error: null });

      try {
        const engine = engineRef.current ?? createEngine();
        engineRef.current = engine;
        await runAnalysis({
          gameId,
          engine,
          depth,
          force,
          thresholds,
          signal: controller.signal,
          onProgress: (progress) => {
            if (!mountedRef.current) return;
            setState((previous) => ({ ...previous, progress }));
          },
        });
        if (mountedRef.current) {
          setState({ running: false, cancelling: false, depth, progress: null, error: null });
        }
      } catch (error) {
        if (!mountedRef.current) return;
        if (isAbortError(error)) {
          setState({ running: false, cancelling: false, depth, progress: null, error: null });
        } else {
          setState({
            running: false,
            cancelling: false,
            depth,
            progress: null,
            error: error instanceof Error ? error.message : t('review.error.failed'),
          });
        }
      } finally {
        if (controllerRef.current === controller) {
          controllerRef.current = null;
        }
      }
    },
    [createEngine, gameId, runAnalysis, thresholds],
  );

  const cancel = useCallback(() => {
    const controller = controllerRef.current;
    if (!controller) return;
    setState((previous) => (previous.running ? { ...previous, cancelling: true } : previous));
    controller.abort();
  }, []);

  return { state, analyze, cancel };
}
