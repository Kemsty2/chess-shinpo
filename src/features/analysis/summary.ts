import { accuracyFromMoveAccuracies, moveAccuracyFromEvals } from './eval';
import { MOVE_CLASSIFICATIONS, type EngineScore, type MoveClassification } from './types';

export type SideToMove = 'w' | 'b';

/** Minimal move shape needed to summarize a side's accuracy and mistakes. */
export interface SummarizableMove {
  color: SideToMove;
  classification: MoveClassification;
  winPercentDrop: number;
  cpLoss: number;
  evalBefore: EngineScore;
  evalAfter: EngineScore;
}

export interface SideAnalysisSummary {
  moves: number;
  counts: Record<MoveClassification, number>;
  accuracy: number | null;
  averageCpLoss: number | null;
}

export function emptyMoveCounts(): Record<MoveClassification, number> {
  const counts = {} as Record<MoveClassification, number>;
  for (const classification of MOVE_CLASSIFICATIONS) {
    counts[classification] = 0;
  }
  return counts;
}

/**
 * Summarizes only one side's moves (normally the library user's): counts,
 * APEX-calibrated accuracy from stored evaluations, and average centipawn loss.
 */
export function summarizeMovesForSide(
  moves: readonly SummarizableMove[],
  color: SideToMove,
): SideAnalysisSummary {
  const sideMoves = moves.filter((move) => move.color === color);
  const counts = emptyMoveCounts();
  if (sideMoves.length === 0) {
    return { moves: 0, counts, accuracy: null, averageCpLoss: null };
  }
  let totalCpLoss = 0;
  for (const move of sideMoves) {
    counts[move.classification] += 1;
    totalCpLoss += move.cpLoss;
  }
  const accuracies = sideMoves.map((move) =>
    moveAccuracyFromEvals(move.evalBefore, move.evalAfter),
  );
  return {
    moves: sideMoves.length,
    counts,
    accuracy: accuracyFromMoveAccuracies(accuracies),
    averageCpLoss: Math.round(totalCpLoss / sideMoves.length),
  };
}
