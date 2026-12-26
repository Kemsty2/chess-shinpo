import { Chess, type Square } from 'chess.js';
import { scoreToCp } from '../eval';
import { createsFork, isSacrifice, PIECE_VALUES } from '../tactics';
import type { EngineScore } from '../types';
import { parseUciMove } from '../uci';
import type { SideToMove } from '../summary';

export interface MoveIdea {
  id: string;
  label: string;
}

const PIECE_NAMES: Record<string, string> = {
  p: 'pawn',
  n: 'knight',
  b: 'bishop',
  r: 'rook',
  q: 'queen',
  k: 'king',
};

function pieceName(type: string): string {
  return PIECE_NAMES[type] ?? type;
}

function chessFor(fen: string): Chess | null {
  try {
    return new Chess(fen);
  } catch {
    return null;
  }
}

/**
 * Describes the tactical and attacking ideas behind the engine's suggested
 * move: checkmate/check, captures, promotions, forks, sacrifices and enemy
 * pieces that the moved piece attacks after the move.
 */
export function describeMoveIdeas(fen: string, uci: string | null): MoveIdea[] {
  if (!uci) return [];
  const parsed = parseUciMove(uci);
  if (!parsed) return [];
  const chess = chessFor(fen);
  if (!chess) return [];

  const moving = chess.get(parsed.from as Square);
  if (!moving) return [];

  const target = chess.get(parsed.to as Square);
  let capturedType: string | null = target && target.color !== moving.color ? target.type : null;
  if (!capturedType && moving.type === 'p' && parsed.from[0] !== parsed.to[0]) {
    const capturedSquare = `${parsed.to[0]}${parsed.from[1]}` as Square;
    const enPassant = chess.get(capturedSquare);
    if (enPassant?.type === 'p' && enPassant.color !== moving.color) {
      capturedType = 'p';
    }
  }

  let moved;
  try {
    moved = chess.move({
      from: parsed.from,
      to: parsed.to,
      promotion: parsed.promotion,
    });
  } catch {
    return [];
  }

  const ideas: MoveIdea[] = [];
  if (chess.isCheckmate()) {
    ideas.push({ id: 'checkmate', label: 'Checkmate' });
  } else if (chess.isCheck()) {
    ideas.push({ id: 'check', label: 'Check' });
  }
  if (capturedType) {
    ideas.push({ id: 'capture', label: `Captures the ${pieceName(capturedType)}` });
  }
  if (parsed.promotion) {
    ideas.push({ id: 'promotion', label: `Promotes to a ${pieceName(parsed.promotion)}` });
  }
  if (createsFork(fen, uci)) {
    ideas.push({ id: 'fork', label: 'Creates a fork' });
  }
  if (isSacrifice(fen, uci)) {
    ideas.push({ id: 'sacrifice', label: 'Sacrifices material' });
  }

  const enemyColor = moved.color === 'w' ? 'b' : 'w';
  const attacked: Array<{ square: string; type: string; value: number }> = [];
  for (const row of chess.board()) {
    for (const piece of row) {
      if (!piece || piece.color !== enemyColor || piece.type === 'k') continue;
      const attackers = chess.attackers(piece.square, moved.color);
      if (attackers.includes(moved.to)) {
        attacked.push({
          square: piece.square,
          type: piece.type,
          value: PIECE_VALUES[piece.type] ?? 0,
        });
      }
    }
  }
  attacked.sort(
    (left, right) => right.value - left.value || left.square.localeCompare(right.square),
  );
  for (const piece of attacked.slice(0, 3)) {
    ideas.push({
      id: `attacks-${piece.square}`,
      label: `Attacks the ${pieceName(piece.type)} on ${piece.square}`,
    });
  }

  return ideas;
}

/** Human-readable summary of an engine score from White's perspective. */
export function describeEvaluation(score: EngineScore, sideToMove: SideToMove): string {
  if (score.type === 'mate') {
    if (score.value === 0) {
      return sideToMove === 'w' ? 'Black wins by checkmate' : 'White wins by checkmate';
    }
    const whiteMate = sideToMove === 'w' ? score.value : -score.value;
    const side = whiteMate > 0 ? 'White' : 'Black';
    return `${side} has a forced mate in ${Math.abs(score.value)}`;
  }
  const whiteCp = sideToMove === 'w' ? scoreToCp(score) : -scoreToCp(score);
  const absolute = Math.abs(whiteCp);
  if (absolute < 30) return 'Equal position';
  const side = whiteCp > 0 ? 'White' : 'Black';
  if (absolute < 100) return `${side} is slightly better`;
  if (absolute < 300) return `${side} is better`;
  return `${side} is winning`;
}
