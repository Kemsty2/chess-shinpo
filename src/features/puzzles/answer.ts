import { Chess, type Square } from 'chess.js';
import type { PuzzleEntity } from '../../db/database';
import type { PromotionPiece } from '../analysis/uci';
import { buildBestLine, formatMoveLabel } from '../review/review';

export interface PuzzleMove {
  from: string;
  to: string;
  uci: string;
  san: string;
  promotion?: PromotionPiece;
}

function loadPosition(fen: string): Chess | null {
  try {
    return new Chess(fen);
  } catch {
    return null;
  }
}

/** Legal destination squares for one piece, sorted for stable UI/tests. */
export function legalDestinations(fen: string, square: string): string[] {
  const chess = loadPosition(fen);
  if (!chess) return [];
  try {
    const moves = chess.moves({ square: square as Square, verbose: true });
    return [...new Set(moves.map((move) => move.to))].sort();
  } catch {
    return [];
  }
}

/** Resolves a click-to-move attempt, auto-promoting to a queen when offered. */
export function findPuzzleMove(fen: string, from: string, to: string): PuzzleMove | null {
  const chess = loadPosition(fen);
  if (!chess) return null;
  try {
    const matches = chess
      .moves({ verbose: true })
      .filter((move) => move.from === from && move.to === to);
    if (matches.length === 0) return null;
    const chosen = matches.find((move) => move.promotion === 'q') ?? matches[0];
    if (!chosen) return null;
    const promotion = chosen.promotion ? (chosen.promotion as PromotionPiece) : undefined;
    return {
      from: chosen.from,
      to: chosen.to,
      uci: `${chosen.from}${chosen.to}${promotion ?? ''}`,
      san: chosen.san,
      ...(promotion ? { promotion } : {}),
    };
  } catch {
    return null;
  }
}

export function isCorrectPuzzleMove(puzzle: Pick<PuzzleEntity, 'bestMove'>, uci: string): boolean {
  return puzzle.bestMove === uci;
}

export function puzzlePrompt(puzzle: Pick<PuzzleEntity, 'sideToMove'>): string {
  return puzzle.sideToMove === 'w' ? 'White to play' : 'Black to play';
}

export function explainPuzzle(puzzle: PuzzleEntity): string {
  const best = formatMoveLabel({
    color: puzzle.sideToMove,
    moveNumber: puzzle.moveNumber,
    san: puzzle.bestMoveSan,
  });
  const tail = `Best was ${best}.`;
  switch (puzzle.theme) {
    case 'missed_mate':
      return `A forced mate was available. ${tail}`;
    case 'allowed_mate':
      return `This move allowed a forced mate. ${tail}`;
    case 'missed_capture':
      return `A capture was available. ${tail}`;
    case 'allowed_capture':
      return `Your move left a capture for your opponent. ${tail}`;
    case 'missed_fork':
      return `A fork was available. ${tail}`;
    case 'positional':
    default:
      return `A stronger move was available. ${tail}`;
  }
}

export function puzzleBestLineSan(puzzle: Pick<PuzzleEntity, 'fen' | 'bestLine'>): string[] {
  return buildBestLine(puzzle.fen, puzzle.bestLine).map((move) => move.san);
}
