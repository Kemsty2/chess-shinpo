import { Chess, type Square } from 'chess.js';
import { parseUciMove } from './uci';
import type { EngineScore, MistakeTag, MoveClassification } from './types';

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

const PIECE_VALUES: Record<string, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 100,
};

function isSevere(classification: MoveClassification): boolean {
  return (
    classification === 'inaccuracy' || classification === 'mistake' || classification === 'blunder'
  );
}

function isCapture(fen: string, uci: string): boolean {
  const parsed = parseUciMove(uci);
  if (!parsed) return false;
  let chess: Chess;
  try {
    chess = new Chess(fen);
  } catch {
    return false;
  }
  const moving = chess.get(parsed.from as Square);
  if (!moving) return false;
  const target = chess.get(parsed.to as Square);
  if (target && target.color !== moving.color) return true;
  if (moving.type === 'p' && parsed.from.charAt(0) !== parsed.to.charAt(0) && !target) {
    // En passant: the captured pawn sits beside the destination on the from-rank.
    const capturedSquare = `${parsed.to.charAt(0)}${parsed.from.charAt(1)}` as Square;
    const captured = chess.get(capturedSquare);
    return captured?.type === 'p' && captured.color !== moving.color;
  }
  return false;
}

function createsFork(fen: string, uci: string): boolean {
  const parsed = parseUciMove(uci);
  if (!parsed) return false;
  let chess: Chess;
  try {
    chess = new Chess(fen);
    const moved = chess.move({
      from: parsed.from,
      to: parsed.to,
      promotion: parsed.promotion,
    });
    const enemyColor = moved.color === 'w' ? 'b' : 'w';
    const movedType = moved.piece;
    if (movedType === 'k') return false;

    let valuableTargetsAttacked = 0;
    for (const row of chess.board()) {
      for (const piece of row) {
        if (!piece || piece.color !== enemyColor) continue;
        if ((PIECE_VALUES[piece.type] ?? 0) < 3) continue;
        const attackers = chess.attackers(piece.square, moved.color);
        if (attackers.includes(moved.to)) valuableTargetsAttacked += 1;
      }
    }
    return valuableTargetsAttacked >= 2;
  } catch {
    return false;
  }
}

/**
 * Heuristic tactical labels for inaccurate/mistake/blunder moves. Best and
 * good moves never receive tags.
 */
export function detectMistakeTags(context: MistakeTagContext): MistakeTag[] {
  if (!isSevere(context.classification)) return [];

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
