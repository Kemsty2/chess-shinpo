import type { AnalysisEntity } from '../../db/database';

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
