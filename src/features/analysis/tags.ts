import { isSevereClassification } from './types';
import type { EngineScore, MistakeTag, MoveClassification } from './types';
import { createsFork, isCapture } from './tactics';

export interface MistakeTagContext {
  fenBefore: string;
  fenAfter: string;
  playedUci: string;
  /** Engine best move from the before position (UCI). */
  bestMove: string | null;
  /** Opponent engine best reply from the after position (UCI). */
  replyBestMove: string | null;
  /** Evaluation before the move (mover's perspective, side to move). */
  evalBefore: EngineScore;
  /** Evaluation after the move (opponent's perspective, side to move). */
  evalAfter: EngineScore;
  classification: MoveClassification;
}

/**
 * Heuristic tactical labels for severe moves (inaccuracy, mistake, miss,
 * blunder). Earlier positive classes never receive mistake tags.
 */
export function detectMistakeTags(context: MistakeTagContext): MistakeTag[] {
  if (!isSevereClassification(context.classification)) return [];

  const tags: MistakeTag[] = [];
  const { bestMove, playedUci, evalBefore, evalAfter } = context;

  const missedMate =
    evalBefore.type === 'mate' &&
    evalBefore.value > 0 &&
    (evalAfter.type !== 'mate' || evalAfter.value > 0);
  if (missedMate) tags.push('missed_mate');

  if (evalAfter.type === 'mate' && evalAfter.value > 0) {
    tags.push('allowed_mate');
  }

  if (bestMove && bestMove !== playedUci) {
    if (isCapture(context.fenBefore, bestMove) && !isCapture(context.fenBefore, playedUci)) {
      tags.push('missed_capture');
    }
    if (createsFork(context.fenBefore, bestMove) && !createsFork(context.fenBefore, playedUci)) {
      tags.push('missed_fork');
    }
  }

  if (context.replyBestMove && isCapture(context.fenAfter, context.replyBestMove)) {
    tags.push('allowed_capture');
  }

  return tags;
}
