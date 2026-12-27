import { Chess, type Move } from 'chess.js';
import { t } from '../../i18n';

export class PgnParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PgnParseError';
  }
}

export interface ParsedMove {
  /** 1-based half-move number from the start of the game. */
  ply: number;
  moveNumber: number;
  color: 'w' | 'b';
  san: string;
  from: string;
  to: string;
  /** UCI notation including promotion suffix when present. */
  uci: string;
  fenBefore: string;
  fenAfter: string;
}

export interface ParsedGame {
  startFen: string;
  finalFen: string;
  moves: ParsedMove[];
}

export function parsePgn(pgn: string): ParsedGame {
  if (pgn.trim() === '') {
    throw new PgnParseError(t('games.pgn.empty'));
  }

  const chess = new Chess();
  try {
    chess.loadPgn(pgn);
  } catch (error) {
    throw new PgnParseError(error instanceof Error ? error.message : t('games.pgn.couldNotParse'));
  }

  let history: Move[];
  try {
    history = chess.history({ verbose: true });
  } catch (error) {
    throw new PgnParseError(
      error instanceof Error ? error.message : t('games.pgn.couldNotReadMoves'),
    );
  }

  const startFen = history[0]?.before ?? new Chess().fen();
  const moves: ParsedMove[] = history.map((move, index) => ({
    ply: index + 1,
    moveNumber: Math.floor(index / 2) + 1,
    color: move.color,
    san: move.san,
    from: move.from,
    to: move.to,
    uci: `${move.from}${move.to}${move.promotion ?? ''}`,
    fenBefore: move.before,
    fenAfter: move.after,
  }));

  return {
    startFen,
    finalFen: moves[moves.length - 1]?.fenAfter ?? startFen,
    moves,
  };
}

export function formatPlyLabel(move: ParsedMove): string {
  return move.color === 'w'
    ? `${move.moveNumber}. ${move.san}`
    : `${move.moveNumber}... ${move.san}`;
}

export function getFenAtPly(parsed: ParsedGame, ply: number): string {
  if (ply <= 0 || parsed.moves.length === 0) return parsed.startFen;
  const clamped = Math.min(ply, parsed.moves.length);
  return parsed.moves[clamped - 1]?.fenAfter ?? parsed.startFen;
}
