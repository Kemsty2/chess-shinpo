import { Chess } from 'chess.js';
import { normalizeFen } from '../analysis/fen';
import { parseUciMove } from '../analysis/uci';
import { isPuzzleTheme, type PuzzleTheme } from '../puzzles/types';
import type { GeneratedPuzzleDraft } from './types';

export interface ValidatedGeneratedPuzzle {
  draft: GeneratedPuzzleDraft;
  theme: PuzzleTheme;
  fen: string;
  normalizedFen: string;
  sideToMove: 'w' | 'b';
  moveNumber: number;
  uciLine: string[];
  sanLine: string[];
  bestMove: string;
  bestMoveSan: string;
}

export type PuzzleValidationResult =
  { ok: true; value: ValidatedGeneratedPuzzle } | { ok: false; reason: string };

export interface ValidatePuzzleOptions {
  moveCount: number;
  themes: readonly PuzzleTheme[];
}

const VALIDATION_THEMES = new Set<PuzzleTheme>([
  'missed_mate',
  'allowed_mate',
  'missed_capture',
  'allowed_capture',
  'missed_fork',
  'positional',
]);

function fieldsFromFen(fen: string): string[] {
  return fen.trim().split(/\s+/);
}

function withTurn(fen: string, turn: 'w' | 'b'): string {
  const fields = fieldsFromFen(fen);
  fields[1] = turn;
  return fields.join(' ');
}

function hasLegalMaterial(chess: Chess): boolean {
  let whiteKings = 0;
  let blackKings = 0;
  for (const row of chess.board()) {
    for (const square of row) {
      if (!square) continue;
      const rank = square.square[1];
      if (square.type === 'p' && (rank === '1' || rank === '8')) return false;
      if (square.type === 'k') {
        if (square.color === 'w') whiteKings += 1;
        else blackKings += 1;
      }
    }
  }
  return whiteKings === 1 && blackKings === 1;
}

function resolveTheme(draft: GeneratedPuzzleDraft, options: ValidatePuzzleOptions): PuzzleTheme {
  if (isPuzzleTheme(draft.theme) && VALIDATION_THEMES.has(draft.theme)) return draft.theme;
  return options.themes[0] ?? 'positional';
}

function parseSolution(
  startFen: string,
  solution: string[],
): { uci: string[]; san: string[]; finalFen: string } | null {
  let chess: Chess;
  try {
    chess = new Chess(startFen);
  } catch {
    return null;
  }
  const uci: string[] = [];
  const san: string[] = [];
  for (const raw of solution) {
    if (typeof raw !== 'string') return null;
    const token = raw.trim().replace(/[!?]+$/, '');
    if (token === '') return null;
    let moved: ReturnType<Chess['move']> | null = null;
    const parsedUci = parseUciMove(token.toLowerCase());
    if (parsedUci) {
      try {
        moved = chess.move({
          from: parsedUci.from,
          to: parsedUci.to,
          promotion: parsedUci.promotion,
        });
      } catch {
        moved = null;
      }
    }
    if (!moved) {
      try {
        moved = chess.move(token);
      } catch {
        moved = null;
      }
    }
    if (!moved) return null;
    uci.push(`${moved.from}${moved.to}${moved.promotion ?? ''}`);
    san.push(moved.san);
  }
  return { uci, san, finalFen: chess.fen() };
}

/**
 * Validates a generated puzzle with chess.js before it reaches the trainer.
 * The solution must be a legal line of the requested length and mate-themed
 * puzzles must end in checkmate.
 */
export function validateGeneratedPuzzle(
  draft: GeneratedPuzzleDraft,
  options: ValidatePuzzleOptions,
): PuzzleValidationResult {
  if (!Number.isInteger(options.moveCount) || options.moveCount < 1 || options.moveCount > 5) {
    return { ok: false, reason: 'invalid_move_count' };
  }
  const expectedPlies = options.moveCount * 2 - 1;
  if (draft.moveCount !== options.moveCount) {
    return { ok: false, reason: 'wrong_move_count' };
  }
  if (!Array.isArray(draft.solution) || draft.solution.length !== expectedPlies) {
    return { ok: false, reason: 'wrong_solution_length' };
  }
  const trimmedFen = typeof draft.fen === 'string' ? draft.fen.trim() : '';
  const normalizedFen = normalizeFen(trimmedFen);
  if (!normalizedFen) {
    return { ok: false, reason: 'invalid_fen' };
  }
  let chess: Chess;
  try {
    chess = new Chess(trimmedFen);
  } catch {
    return { ok: false, reason: 'invalid_fen' };
  }
  if (!hasLegalMaterial(chess)) {
    return { ok: false, reason: 'illegal_position' };
  }
  const sideToMove = chess.turn();
  const opponent: 'w' | 'b' = sideToMove === 'w' ? 'b' : 'w';
  try {
    if (new Chess(withTurn(trimmedFen, opponent)).isCheck()) {
      return { ok: false, reason: 'illegal_position' };
    }
  } catch {
    return { ok: false, reason: 'invalid_fen' };
  }

  const parsed = parseSolution(trimmedFen, draft.solution);
  if (!parsed) return { ok: false, reason: 'illegal_solution' };

  const theme = resolveTheme(draft, options);
  if (theme === 'missed_mate') {
    const final = new Chess(parsed.finalFen);
    if (!final.isCheckmate()) return { ok: false, reason: 'mate_required' };
  }

  const fields = fieldsFromFen(trimmedFen);
  const parsedMoveNumber = Number(fields[5] ?? '1');
  const moveNumber =
    Number.isFinite(parsedMoveNumber) && parsedMoveNumber >= 1 ? Math.floor(parsedMoveNumber) : 1;
  const bestMove = parsed.uci[0];
  const bestMoveSan = parsed.san[0];
  if (!bestMove || !bestMoveSan) return { ok: false, reason: 'illegal_solution' };

  return {
    ok: true,
    value: {
      draft: { ...draft, theme, fen: trimmedFen, solution: [...parsed.uci] },
      theme,
      fen: trimmedFen,
      normalizedFen,
      sideToMove,
      moveNumber,
      uciLine: parsed.uci,
      sanLine: parsed.san,
      bestMove,
      bestMoveSan,
    },
  };
}
