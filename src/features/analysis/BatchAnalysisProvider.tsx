import { useMemo, type ReactNode } from 'react';
import { useSettings } from '../settings/useSettings';
import { defaultBatchConcurrency } from './batchConcurrency';
import { BatchAnalysisContext, type BatchAnalysisContextValue } from './batchAnalysisContext';
import { useGameBatchAnalysis, type UseGameBatchAnalysisOptions } from './useGameBatchAnalysis';

export interface BatchAnalysisProviderProps {
  children: ReactNode;
  createEngine?: UseGameBatchAnalysisOptions['createEngine'];
  runBatchAnalysis?: UseGameBatchAnalysisOptions['runBatchAnalysis'];
  concurrency?: number;
}

export function BatchAnalysisProvider({
  children,
  createEngine,
  runBatchAnalysis,
  concurrency,
}: BatchAnalysisProviderProps) {
  const { settings } = useSettings();
  const resolvedConcurrency = useMemo(
    () => concurrency ?? defaultBatchConcurrency(),
    [concurrency],
  );
  const batch = useGameBatchAnalysis({
    createEngine,
    runBatchAnalysis,
    concurrency: resolvedConcurrency,
    thresholds: settings.thresholds,
  });
  const value = useMemo<BatchAnalysisContextValue>(
    () => ({
      state: batch.state,
      start: batch.start,
      cancel: batch.cancel,
      reset: batch.reset,
    }),
    [batch.state, batch.start, batch.cancel, batch.reset],
  );

  return <BatchAnalysisContext.Provider value={value}>{children}</BatchAnalysisContext.Provider>;
}
