import { createContext, useContext } from 'react';
import type { BatchAnalysisState } from './useGameBatchAnalysis';

export interface BatchAnalysisContextValue {
  state: BatchAnalysisState;
  start: (gameIds: string[], depth: number, force?: boolean) => Promise<void>;
  cancel: () => void;
  reset: () => void;
}

export const BatchAnalysisContext = createContext<BatchAnalysisContextValue | null>(null);

export function useBatchAnalysis(): BatchAnalysisContextValue {
  const context = useContext(BatchAnalysisContext);
  if (!context) {
    throw new Error('useBatchAnalysis must be used inside BatchAnalysisProvider');
  }
  return context;
}
