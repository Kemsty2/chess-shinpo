import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { isAbortError } from '../../../lib/abort';
import { getTerminalEvaluation, normalizeFen } from '../fen';
import { StockfishEngine } from '../stockfishEngine';
import type { EngineClient, EngineEvaluation } from '../types';

export type LiveAnalysisStatus = 'analyzing' | 'ready' | 'error';

export interface LiveAnalysisResult {
  status: LiveAnalysisStatus;
  evaluation: EngineEvaluation | null;
  error: string | null;
  retry: () => void;
}

export interface UseLiveAnalysisOptions {
  fen: string;
  depth: number;
  createEngine?: () => EngineClient;
  onEvaluation?: (fen: string, depth: number, evaluation: EngineEvaluation) => void;
}

interface AnalysisState {
  key: string;
  evaluation: EngineEvaluation | null;
  error: string | null;
}

type PositionValidation =
  { kind: 'invalid' } | { kind: 'terminal'; evaluation: EngineEvaluation } | { kind: 'engine' };

function defaultCreateEngine(): EngineClient {
  return new StockfishEngine();
}

function errorMessage(error: unknown): string {
  return error instanceof Error && error.message
    ? error.message
    : 'The engine could not analyze this position.';
}

/**
 * Evaluates the current live-analysis position. A new position or depth
 * cancels the previous request, terminal positions resolve without touching
 * the engine, and the worker is disposed when the board unmounts.
 */
export function useLiveAnalysis({
  fen,
  depth,
  createEngine = defaultCreateEngine,
  onEvaluation,
}: UseLiveAnalysisOptions): LiveAnalysisResult {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<AnalysisState | null>(null);
  const engineRef = useRef<EngineClient | null>(null);
  const createEngineRef = useRef(createEngine);
  const onEvaluationRef = useRef(onEvaluation);

  useEffect(() => {
    createEngineRef.current = createEngine;
    onEvaluationRef.current = onEvaluation;
  }, [createEngine, onEvaluation]);

  const validation = useMemo<PositionValidation>(() => {
    if (normalizeFen(fen) === null) return { kind: 'invalid' };
    const terminal = getTerminalEvaluation(fen);
    return terminal ? { kind: 'terminal', evaluation: terminal } : { kind: 'engine' };
  }, [fen]);

  const requestKey = `${fen}\u0000${depth}\u0000${attempt}`;
  const validationKind = validation.kind;

  useEffect(() => {
    if (validationKind !== 'engine') return;
    const controller = new AbortController();
    let active = true;

    void Promise.resolve().then(async () => {
      if (!active) return;
      try {
        const engine = engineRef.current ?? createEngineRef.current();
        engineRef.current = engine;
        const evaluation = await engine.evaluate({
          fen,
          depth,
          signal: controller.signal,
        });
        if (!active || controller.signal.aborted) return;
        onEvaluationRef.current?.(fen, depth, evaluation);
        setState({ key: requestKey, evaluation, error: null });
      } catch (error) {
        if (!active || controller.signal.aborted || isAbortError(error)) return;
        setState({ key: requestKey, evaluation: null, error: errorMessage(error) });
      }
    });

    return () => {
      active = false;
      controller.abort();
    };
  }, [depth, fen, requestKey, validationKind]);

  useEffect(
    () => () => {
      engineRef.current?.dispose();
      engineRef.current = null;
    },
    [],
  );

  const retry = useCallback(() => {
    setState(null);
    setAttempt((value) => value + 1);
  }, []);

  if (validation.kind === 'invalid') {
    return {
      status: 'error',
      evaluation: null,
      error: 'This position is not valid.',
      retry,
    };
  }
  if (validation.kind === 'terminal') {
    return {
      status: 'ready',
      evaluation: validation.evaluation,
      error: null,
      retry,
    };
  }
  if (state && state.key === requestKey) {
    if (state.evaluation) {
      return { status: 'ready', evaluation: state.evaluation, error: null, retry };
    }
    return {
      status: 'error',
      evaluation: null,
      error: state.error ?? 'The engine could not analyze this position.',
      retry,
    };
  }
  return { status: 'analyzing', evaluation: null, error: null, retry };
}
