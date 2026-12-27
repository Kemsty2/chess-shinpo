import { Chess, type Square } from 'chess.js';
import { parseUciMove } from './uci';

export const PIECE_VALUES: Record<string, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 100,
};

function chessFor(fen: string): Chess | null {
  try {
    return new Chess(fen);
  } catch {
    return null;
  }
}

/** Material value of the piece captured by `uci` in `fen`, or 0 for a quiet move. */
export function capturedValue(fen: string, uci: string): number {
  const parsed = parseUciMove(uci);
  if (!parsed) return 0;
  const chess = chessFor(fen);
  if (!chess) return 0;
  try {
    const moving = chess.get(parsed.from as Square);
    if (!moving) return 0;
    const target = chess.get(parsed.to as Square);
    if (target && target.color !== moving.color) {
      return PIECE_VALUES[target.type] ?? 0;
    }
    if (moving.type === 'p' && parsed.from.charAt(0) !== parsed.to.charAt(0) && !target) {
      const capturedSquare = `${parsed.to.charAt(0)}${parsed.from.charAt(1)}` as Square;
      const captured = chess.get(capturedSquare);
      if (captured?.type === 'p' && captured.color !== moving.color) return 1;
    }
  } catch {
    return 0;
  }
  return 0;
}

export function isCapture(fen: string, uci: string): boolean {
  return capturedValue(fen, uci) > 0;
}

/** True when the played move creates at least two valuable attacked targets. */
export function createsFork(fen: string, uci: string): boolean {
  const parsed = parseUciMove(uci);
  if (!parsed) return false;
  const chess = chessFor(fen);
  if (!chess) return false;
  try {
    const moved = chess.move({
      from: parsed.from,
      to: parsed.to,
      promotion: parsed.promotion,
    });
    const enemyColor = moved.color === 'w' ? 'b' : 'w';
    if (moved.piece === 'k') return false;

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

export function deliversCheckmate(fen: string, uci: string): boolean {
  const parsed = parseUciMove(uci);
  if (!parsed) return false;
  const chess = chessFor(fen);
  if (!chess) return false;
  try {
    chess.move({ from: parsed.from, to: parsed.to, promotion: parsed.promotion });
    return chess.isCheckmate();
  } catch {
    return false;
  }
}

export function givesCheck(fen: string, uci: string): boolean {
  const parsed = parseUciMove(uci);
  if (!parsed) return false;
  const chess = chessFor(fen);
  if (!chess) return false;
  try {
    chess.move({ from: parsed.from, to: parsed.to, promotion: parsed.promotion });
    return chess.isCheck();
  } catch {
    return false;
  }
}

export function isPromotionMove(uci: string): boolean {
  return parseUciMove(uci)?.promotion !== undefined;
}

/**
 * True when the moved piece is worth more than what it captured and lands on a
 * square attacked by the opponent, i.e. a material sacrifice (including pawn
 * and exchange sacrifices).
 */
export function isSacrifice(fen: string, uci: string): boolean {
  const parsed = parseUciMove(uci);
  if (!parsed) return false;
  const chess = chessFor(fen);
  if (!chess) return false;
  try {
    const moving = chess.get(parsed.from as Square);
    if (!moving) return false;
    const gained = capturedValue(fen, uci);
    const risked = PIECE_VALUES[moving.type] ?? 0;
    if (risked - gained < 1) return false;
    const moved = chess.move({
      from: parsed.from,
      to: parsed.to,
      promotion: parsed.promotion,
    });
    const enemyColor = moved.color === 'w' ? 'b' : 'w';
    return chess.attackers(parsed.to as Square, enemyColor).length > 0;
  } catch {
    return false;
  }
}

/** Net material won immediately by the move (captured value minus moved piece value). */
export function materialGain(fen: string, uci: string): number {
  const parsed = parseUciMove(uci);
  if (!parsed) return 0;
  const chess = chessFor(fen);
  if (!chess) return 0;
  try {
    const moving = chess.get(parsed.from as Square);
    if (!moving) return 0;
    const gained = capturedValue(fen, uci);
    if (gained === 0) return 0;
    return gained - (PIECE_VALUES[moving.type] ?? 0);
  } catch {
    return 0;
  }
}
