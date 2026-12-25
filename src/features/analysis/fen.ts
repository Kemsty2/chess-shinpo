import { Chess } from 'chess.js';
import { parseUciMove } from './uci';
import type { EngineEvaluation } from './types';

const PLACEMENT_PATTERN = /^[pnbrqkPNBRQK1-8/]+$/;
const CASTLING_PATTERN = /^(-|[KQkq]{1,4})$/;
const EN_PASSANT_PATTERN = /^(-|[a-h][1-8])$/;
const DIGITS_PATTERN = /^\d+$/;

/**
 * Validates a FEN and returns a canonical form with move counters reset.
 * This keeps engine commands safe and lets repeated positions share a cache
 * entry regardless of the halfmove/fullmove counters.
 */
export function normalizeFen(fen: string): string | null {
  if (typeof fen !== 'string' || /[\r\n]/.test(fen)) return null;
  const trimmed = fen.trim();
  if (trimmed === '') return null;
  const parts = trimmed.split(/\s+/);
  if (parts.length !== 6) return null;
  const [placement, turn, castling, enPassant, halfmove, fullmove] = parts;
  if (
    placement === undefined ||
    turn === undefined ||
    castling === undefined ||
    enPassant === undefined ||
    halfmove === undefined ||
    fullmove === undefined
  ) {
    return null;
  }
  if (!PLACEMENT_PATTERN.test(placement)) return null;
  if (turn !== 'w' && turn !== 'b') return null;
  if (!CASTLING_PATTERN.test(castling)) return null;
  if (!EN_PASSANT_PATTERN.test(enPassant)) return null;
  if (!DIGITS_PATTERN.test(halfmove) || !DIGITS_PATTERN.test(fullmove)) return null;

  const normalized = `${placement} ${turn} ${castling} ${enPassant} 0 1`;
  try {
    // Structural validation: rank/file sizes, kings, castling and en-passant
    // consistency are all enforced by chess.js.
    new Chess(normalized);
  } catch {
    return null;
  }
  return normalized;
}

export function positionCacheKey(fen: string, depth: number): string | null {
  const normalized = normalizeFen(fen);
  if (!normalized) return null;
  return `${normalized}|${depth}`;
}

/**
 * Handles checkmate and drawn terminal positions without an engine call.
 * `mate 0` means the side to move is already checkmated (a loss for them).
 */
export function getTerminalEvaluation(fen: string): EngineEvaluation | null {
  let chess: Chess;
  try {
    chess = new Chess(fen);
  } catch {
    return null;
  }
  if (chess.isCheckmate()) {
    return {
      score: { type: 'mate', value: 0 },
      bestMove: null,
      pv: [],
      depth: 0,
    };
  }
  if (chess.isDraw()) {
    return {
      score: { type: 'cp', value: 0 },
      bestMove: null,
      pv: [],
      depth: 0,
    };
  }
  return null;
}

export function uciToSan(fen: string, uci: string | null): string | null {
  if (!uci) return null;
  const parsed = parseUciMove(uci);
  if (!parsed) return null;
  try {
    const chess = new Chess(fen);
    const move = chess.move({
      from: parsed.from,
      to: parsed.to,
      promotion: parsed.promotion,
    });
    return move.san;
  } catch {
    return null;
  }
}
