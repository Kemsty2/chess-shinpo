import { computeMoveMetrics } from '../eval';
import type { ClassificationThresholds, EngineEvaluation, MoveClassification } from '../types';

export interface LiveMoveClassification {
  classification: MoveClassification;
  winPercentDrop: number;
  cpLoss: number;
  playedBest: boolean;
}

export interface ClassifyLiveMoveInput {
  fenBefore: string;
  fenAfter: string;
  playedUci: string;
  evalBefore: EngineEvaluation | null | undefined;
  evalAfter: EngineEvaluation | null | undefined;
  thresholds?: ClassificationThresholds;
  isBook?: boolean;
}

/**
 * Classifies one live-analysis move from the engine evaluations of the
 * position before and after it, using the same rules as game review.
 */
export function classifyLiveMove(input: ClassifyLiveMoveInput): LiveMoveClassification | null {
  const { evalBefore, evalAfter } = input;
  if (!evalBefore || !evalAfter) return null;
  const metrics = computeMoveMetrics({
    evalBefore: evalBefore.score,
    evalAfter: evalAfter.score,
    playedUci: input.playedUci,
    bestMove: evalBefore.bestMove,
    thresholds: input.thresholds,
    fenBefore: input.fenBefore,
    fenAfter: input.fenAfter,
    replyBestMove: evalAfter.bestMove,
    isBook: input.isBook,
  });
  return {
    classification: metrics.classification,
    winPercentDrop: metrics.winPercentDrop,
    cpLoss: metrics.cpLoss,
    playedBest: metrics.playedBest,
  };
}
