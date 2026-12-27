import { Chess, type Square } from 'chess.js';
import type { GameEntity, PuzzleEntity } from '../../db/database';
import { getLocale, t } from '../../i18n';
import type { PromotionPiece } from '../analysis/uci';
import { localizedPuzzleContent } from '../coach/content';
import { parsePgn } from '../games/pgn';
import { buildBestLine, formatMoveLabel, type LineMove } from '../review/review';

export interface PuzzleMove {
  from: string;
  to: string;
  uci: string;
  san: string;
  fenAfter: string;
  promotion?: PromotionPiece;
}

export interface PuzzleIntroMove {
  from: string;
  to: string;
  san: string;
  uci: string;
  fenBefore: string;
  fenAfter: string;
  label: string;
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
    const played = chess.move({
      from: chosen.from,
      to: chosen.to,
      promotion: chosen.promotion ?? undefined,
    });
    return {
      from: chosen.from,
      to: chosen.to,
      uci: `${chosen.from}${chosen.to}${promotion ?? ''}`,
      san: played.san,
      fenAfter: chess.fen(),
      ...(promotion ? { promotion } : {}),
    };
  } catch {
    return null;
  }
}

/**
 * Returns the move that led to the puzzle position (the opponent's move just
 * before the user's mistake) when the source game PGN is available.
 */
export function puzzlePreviousMove(
  puzzle: Pick<PuzzleEntity, 'ply' | 'fen'>,
  game: Pick<GameEntity, 'pgn'> | null | undefined,
): PuzzleIntroMove | null {
  if (!game || puzzle.ply <= 1) return null;
  try {
    const parsed = parsePgn(game.pgn);
    const previous = parsed.moves[puzzle.ply - 2];
    if (!previous) return null;
    return {
      from: previous.from,
      to: previous.to,
      san: previous.san,
      uci: previous.uci,
      fenBefore: previous.fenBefore,
      fenAfter: puzzle.fen,
      label: formatMoveLabel(previous),
    };
  } catch {
    return null;
  }
}

export function isCorrectPuzzleMove(puzzle: Pick<PuzzleEntity, 'bestMove'>, uci: string): boolean {
  return puzzle.bestMove === uci;
}

export function puzzlePrompt(puzzle: Pick<PuzzleEntity, 'sideToMove'>): string {
  return puzzle.sideToMove === 'w'
    ? t('puzzles.answer.whiteToPlay')
    : t('puzzles.answer.blackToPlay');
}

/** UCI moves the trainer expects the solver to find, alternating with replies. */
export function puzzleSolutionUcis(
  puzzle: Pick<PuzzleEntity, 'origin' | 'bestMove' | 'bestLine'>,
): string[] {
  if (puzzle.origin === 'generated' && puzzle.bestLine.length > 0) {
    return [...puzzle.bestLine];
  }
  return [puzzle.bestMove];
}

export function puzzleSolutionMoves(
  puzzle: Pick<PuzzleEntity, 'origin' | 'fen' | 'bestMove' | 'bestLine'>,
): LineMove[] {
  return buildBestLine(puzzle.fen, puzzleSolutionUcis(puzzle));
}

export function explainPuzzle(puzzle: PuzzleEntity): string {
  const explanation = localizedPuzzleContent(puzzle, getLocale()).explanation;
  if (puzzle.origin === 'generated' && explanation && explanation.trim() !== '') {
    return explanation;
  }
  const best = formatMoveLabel({
    color: puzzle.sideToMove,
    moveNumber: puzzle.moveNumber,
    san: puzzle.bestMoveSan,
  });
  switch (puzzle.theme) {
    case 'missed_mate':
      return t('puzzles.answer.explain.missed_mate', { best });
    case 'allowed_mate':
      return t('puzzles.answer.explain.allowed_mate', { best });
    case 'missed_capture':
      return t('puzzles.answer.explain.missed_capture', { best });
    case 'allowed_capture':
      return t('puzzles.answer.explain.allowed_capture', { best });
    case 'missed_fork':
      return t('puzzles.answer.explain.missed_fork', { best });
    case 'positional':
    default:
      return t('puzzles.answer.explain.positional', { best });
  }
}

export function puzzleBestLineMoves(
  puzzle: Pick<PuzzleEntity, 'fen' | 'bestMove' | 'bestLine'>,
): LineMove[] {
  const line =
    puzzle.bestLine.length > 0 && puzzle.bestLine[0] === puzzle.bestMove
      ? puzzle.bestLine
      : [puzzle.bestMove];
  return buildBestLine(puzzle.fen, line);
}

export function puzzleBestLineSan(
  puzzle: Pick<PuzzleEntity, 'fen' | 'bestMove' | 'bestLine'>,
): string[] {
  return puzzleBestLineMoves(puzzle).map((move) => move.san);
}
