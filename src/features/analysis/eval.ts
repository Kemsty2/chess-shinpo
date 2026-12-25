import {
  DEFAULT_CLASSIFICATION_THRESHOLDS,
  type ClassificationThresholds,
  type EngineScore,
  type MoveClassification,
} from './types';

/** Centipawn value used to represent a forced mate. */
export const MATE_CP = 10_000;

/** Scale from the Lichess win-percentage model. */
const WIN_PERCENT_CP_SCALE = 0.00368208;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Converts an evaluation to centipawns. Mate (including mate 0, where the side
 * to move is already checkmated) maps to the +/-MATE_CP boundary.
 */
export function scoreToCp(score: EngineScore): number {
  if (score.type === 'cp') return clamp(score.value, -MATE_CP, MATE_CP);
  return score.value > 0 ? MATE_CP : -MATE_CP;
}

/** Win percentage for the side to move, in the range 0..100. */
export function winPercentForSide(score: EngineScore): number {
  if (score.type === 'mate') return score.value > 0 ? 100 : 0;
  const cp = clamp(score.value, -MATE_CP, MATE_CP);
  return 50 + 50 * (2 / (1 + Math.exp(-WIN_PERCENT_CP_SCALE * cp)) - 1);
}

export function classificationFromDrop(
  winPercentDrop: number,
  playedBest: boolean,
  thresholds: ClassificationThresholds = DEFAULT_CLASSIFICATION_THRESHOLDS,
): MoveClassification {
  if (playedBest) return 'best';
  if (winPercentDrop >= thresholds.blunder) return 'blunder';
  if (winPercentDrop >= thresholds.mistake) return 'mistake';
  if (winPercentDrop >= thresholds.inaccuracy) return 'inaccuracy';
  return 'good';
}

export interface MoveMetricsInput {
  /** Evaluation of the position before the move (side to move = mover). */
  evalBefore: EngineScore;
  /** Evaluation of the position after the move (side to move = opponent). */
  evalAfter: EngineScore;
  playedUci: string;
  bestMove: string | null;
  thresholds?: ClassificationThresholds;
}

export interface MoveMetrics {
  moverWinPercentBefore: number;
  moverWinPercentAfter: number;
  winPercentDrop: number;
  cpLoss: number;
  playedBest: boolean;
  classification: MoveClassification;
}

export function computeMoveMetrics(input: MoveMetricsInput): MoveMetrics {
  const { evalBefore, evalAfter, playedUci, bestMove, thresholds } = input;

  const moverWinPercentBefore = winPercentForSide(evalBefore);
  // After the move the opponent is the side to move, so invert their win chance.
  const moverWinPercentAfter = clamp(100 - winPercentForSide(evalAfter), 0, 100);
  const winPercentDrop = Math.max(0, moverWinPercentBefore - moverWinPercentAfter);

  const cpBefore = scoreToCp(evalBefore);
  const cpAfter = -scoreToCp(evalAfter);
  const cpLoss = Math.max(0, cpBefore - cpAfter);

  const playedBest = bestMove !== null && playedUci === bestMove;
  const classification = classificationFromDrop(winPercentDrop, playedBest, thresholds);

  return {
    moverWinPercentBefore,
    moverWinPercentAfter,
    winPercentDrop,
    cpLoss,
    playedBest,
    classification,
  };
}
