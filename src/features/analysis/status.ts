import type { AnalysisEntity } from '../../db/database';
import { t } from '../../i18n';
import { thresholdsEqual, type ClassificationThresholds } from './types';

/**
 * True when a stored analysis is a complete result for a game with `totalMoves`
 * plies. Failed, cancelled, stale and in-progress rows return false so callers
 * can resume or re-run them.
 */
export function isCompleteAnalysis(analysis: AnalysisEntity | null, totalMoves: number): boolean {
  return (
    analysis !== null &&
    analysis.status === 'done' &&
    analysis.totalMoves === totalMoves &&
    analysis.analyzedMoves >= analysis.totalMoves
  );
}

/**
 * True when a complete stored analysis exists at the requested depth (and
 * thresholds, when provided). Uses persisted analysis metadata; the batch
 * runner additionally verifies parsed moves and stored move rows before it
 * skips a game so stale rows are still repaired when selected.
 */
export function isAnalysisCompleteAtDepth(
  analysis: AnalysisEntity | null | undefined,
  depth: number,
  thresholds?: ClassificationThresholds,
): boolean {
  if (!analysis) return false;
  if (analysis.status !== 'done' || analysis.depth !== depth) return false;
  if (analysis.analyzedMoves < analysis.totalMoves) return false;
  if (thresholds && !thresholdsEqual(analysis.thresholds, thresholds)) {
    return false;
  }
  return true;
}

export interface AnalysisStatusLabelOptions {
  /** True only for the game currently running in this tab's active batch. */
  active?: boolean;
}

/** Short status copy used by library rows and batch summaries. */
export function analysisStatusLabel(
  analysis: AnalysisEntity | null | undefined,
  options: AnalysisStatusLabelOptions = {},
): string {
  if (!analysis) return t('games.analysisStatus.notAnalyzed');
  if (isCompleteAnalysis(analysis, analysis.totalMoves)) {
    return t('games.analysisStatus.analyzed', { depth: analysis.depth });
  }
  const percent =
    analysis.totalMoves > 0 ? Math.round((analysis.analyzedMoves / analysis.totalMoves) * 100) : 0;
  if (analysis.status === 'failed') return t('games.analysisStatus.failed');
  if (analysis.status === 'running' && options.active === true) {
    return t('games.analysisStatus.analyzing', { percent });
  }
  if (analysis.status === 'running' || analysis.analyzedMoves > 0) {
    return t('games.analysisStatus.paused', { percent });
  }
  return t('games.analysisStatus.notAnalyzed');
}
