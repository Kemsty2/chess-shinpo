import { classificationFromDrop, classifyMove } from './classification';
import type { ClassificationThresholds, EngineScore, MoveClassification } from './types';

export { classificationFromDrop } from './classification';

/** Centipawn value used to represent a forced mate. */
export const MATE_CP = 10_000;

/** Scale from the Lichess win-percentage model. */
const WIN_PERCENT_CP_SCALE = 0.00368208;

/**
 * APEX accuracy model ("Analysis of Precision & Execution") by Zugzwang
 * (https://4zugzwang.com), MIT License, Copyright (c) 2026 Zugzwang.
 * Parameters are calibrated against reference accuracy scores so the result
 * tracks chess.com's CAPS2 accuracy more closely than the raw Lichess curve.
 */
const APEX_MATE_CP = 10_000;
const APEX_WIN_PERCENT_CP_SCALE = 0.00309;
const APEX_ACCURACY_SCALE = 7.35;
const APEX_ACCURACY_SHAPE = 1.388;
const APEX_AGGREGATION_POWER = 0.439;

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

/** Centipawn score for APEX, with mate mapped to +/- (10000 - moves to mate). */
export function apexScoreToCp(score: EngineScore): number {
  if (score.type === 'cp') return clamp(score.value, -APEX_MATE_CP, APEX_MATE_CP);
  const value = score.value > 0 ? APEX_MATE_CP - score.value : -APEX_MATE_CP - score.value;
  return clamp(value, -APEX_MATE_CP, APEX_MATE_CP);
}

/** APEX winning chance (0..100) for a score from the side-to-move POV. */
export function apexWinPercent(score: EngineScore): number {
  const cp = apexScoreToCp(score);
  return 50 + 50 * (2 / (1 + Math.exp(-APEX_WIN_PERCENT_CP_SCALE * cp)) - 1);
}

/** Per-move accuracy (0..100) from a non-negative win-percentage loss. */
export function moveAccuracyFromLoss(winPercentLoss: number): number {
  if (!Number.isFinite(winPercentLoss) || winPercentLoss <= 0) return 100;
  const raw = 100 * Math.exp(-Math.pow(winPercentLoss / APEX_ACCURACY_SCALE, APEX_ACCURACY_SHAPE));
  return clamp(raw, 0, 100);
}

/**
 * Per-move accuracy from the evaluations before (mover POV) and after
 * (opponent POV) the move.
 */
export function moveAccuracyFromEvals(evalBefore: EngineScore, evalAfter: EngineScore): number {
  const moverBefore = apexWinPercent(evalBefore);
  const moverAfter = clamp(100 - apexWinPercent(evalAfter), 0, 100);
  return moveAccuracyFromLoss(Math.max(0, moverBefore - moverAfter));
}

/**
 * Game accuracy (0..100) from per-move accuracies using APEX's weighted power
 * mean (p < 1, so poor moves pull the score down more than a plain average).
 */
export function accuracyFromMoveAccuracies(accuracies: readonly number[]): number | null {
  if (accuracies.length === 0) return null;
  if (accuracies.every((accuracy) => accuracy >= 100)) return 100;
  let total = 0;
  for (const accuracy of accuracies) {
    total += Math.pow(Math.max(1, clamp(accuracy, 0, 100)), APEX_AGGREGATION_POWER);
  }
  return clamp(Math.pow(total / accuracies.length, 1 / APEX_AGGREGATION_POWER), 0, 100);
}

export interface MoveMetricsInput {
  /** Evaluation of the position before the move (side to move = mover). */
  evalBefore: EngineScore;
  /** Evaluation of the position after the move (side to move = opponent). */
  evalAfter: EngineScore;
  playedUci: string;
  bestMove: string | null;
  thresholds?: ClassificationThresholds;
  fenBefore?: string;
  fenAfter?: string;
  replyBestMove?: string | null;
  isBook?: boolean;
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
  const classification = input.fenBefore
    ? classifyMove({
        fenBefore: input.fenBefore,
        fenAfter: input.fenAfter,
        playedUci,
        bestMove,
        replyBestMove: input.replyBestMove ?? null,
        evalBefore,
        evalAfter,
        moverWinPercentBefore,
        moverWinPercentAfter,
        winPercentDrop,
        playedBest,
        isBook: input.isBook,
        thresholds,
      })
    : classificationFromDrop(winPercentDrop, playedBest, thresholds);

  return {
    moverWinPercentBefore,
    moverWinPercentAfter,
    winPercentDrop,
    cpLoss,
    playedBest,
    classification,
  };
}
