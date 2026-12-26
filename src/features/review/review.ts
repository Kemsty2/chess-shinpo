import { Chess } from 'chess.js';
import type { MoveEvalEntity } from '../../db/database';
import { scoreToCp, winPercentForSide } from '../analysis/eval';
import type { EngineScore, MistakeTag, MoveClassification } from '../analysis/types';
import { parseUciMove } from '../analysis/uci';

export type SideToMove = 'w' | 'b';

export interface PositionEval {
  score: EngineScore;
  sideToMove: SideToMove;
}

export interface EvalSeriesPoint {
  ply: number;
  whiteWinPercent: number;
  classification: MoveClassification | null;
}

export interface LineMove {
  uci: string;
  san: string;
  from: string;
  to: string;
  fenAfter: string;
  moveNumber: number;
  color: SideToMove;
}

export const TAG_LABELS: Record<MistakeTag, string> = {
  missed_mate: 'Missed mate',
  allowed_mate: 'Allowed mate',
  missed_capture: 'Missed capture',
  allowed_capture: 'Allowed capture',
  missed_fork: 'Missed fork',
};

const SEVERE_CLASSIFICATIONS = new Set<MoveClassification>(['inaccuracy', 'mistake', 'blunder']);

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Centipawn score from White's perspective. */
export function toWhiteCp(score: EngineScore, sideToMove: SideToMove): number {
  const cp = scoreToCp(score);
  return sideToMove === 'w' ? cp : -cp;
}

/** White's win percentage (0-100) for a score given from the side-to-move POV. */
export function toWhiteWinPercent(score: EngineScore, sideToMove: SideToMove): number {
  const sidePercent = winPercentForSide(score);
  return clamp(sideToMove === 'w' ? sidePercent : 100 - sidePercent, 0, 100);
}

/** Formats a score from White's perspective, e.g. "+0.35", "-M2" or "0.00". */
export function formatEval(score: EngineScore | null, sideToMove: SideToMove = 'w'): string {
  if (!score) return '—';
  if (score.type === 'mate') {
    const whiteMate = sideToMove === 'w' ? score.value : -score.value;
    if (whiteMate === 0) return sideToMove === 'w' ? '-M0' : '+M0';
    return `${whiteMate > 0 ? '+' : '-'}M${Math.abs(whiteMate)}`;
  }
  const cp = toWhiteCp(score, sideToMove);
  const sign = cp > 0 ? '+' : cp < 0 ? '-' : '';
  return `${sign}${(Math.abs(cp) / 100).toFixed(2)}`;
}

export function getPositionEvaluation(moves: MoveEvalEntity[], ply: number): PositionEval | null {
  if (moves.length === 0) return null;
  if (ply <= 0) {
    const first = moves.reduce((lowest, row) => (row.ply < lowest.ply ? row : lowest));
    return { score: first.evalBefore, sideToMove: first.color };
  }
  const row = moves.find((entry) => entry.ply === ply);
  if (!row) return null;
  return {
    score: row.evalAfter,
    sideToMove: row.color === 'w' ? 'b' : 'w',
  };
}

export function buildEvalSeries(moves: MoveEvalEntity[]): EvalSeriesPoint[] {
  if (moves.length === 0) {
    return [{ ply: 0, whiteWinPercent: 50, classification: null }];
  }
  const sorted = [...moves].sort((a, b) => a.ply - b.ply);
  const first = sorted[0];
  const series: EvalSeriesPoint[] = [
    {
      ply: 0,
      whiteWinPercent: first ? toWhiteWinPercent(first.evalBefore, first.color) : 50,
      classification: null,
    },
  ];
  for (const row of sorted) {
    series.push({
      ply: row.ply,
      whiteWinPercent: toWhiteWinPercent(row.evalAfter, row.color === 'w' ? 'b' : 'w'),
      classification: row.classification,
    });
  }
  return series;
}

export function isSevereClassification(
  classification: MoveClassification,
): classification is 'inaccuracy' | 'mistake' | 'blunder' {
  return SEVERE_CLASSIFICATIONS.has(classification);
}

export function getMistakeMoves(moves: MoveEvalEntity[], color?: SideToMove): MoveEvalEntity[] {
  return moves
    .filter(
      (move) =>
        isSevereClassification(move.classification) &&
        (color === undefined || move.color === color),
    )
    .sort((a, b) => a.ply - b.ply);
}

export interface SideAnalysisSummary {
  moves: number;
  counts: Record<MoveClassification, number>;
  accuracy: number | null;
  averageCpLoss: number | null;
}

export function emptyMoveCounts(): Record<MoveClassification, number> {
  return { best: 0, good: 0, inaccuracy: 0, mistake: 0, blunder: 0 };
}

/**
 * Summarizes only one side's moves (normally the library user's): counts,
 * accuracy from mean win-percentage drop, and average centipawn loss.
 */
export function summarizeMovesForSide(
  moves: MoveEvalEntity[],
  color: SideToMove,
): SideAnalysisSummary {
  const sideMoves = moves.filter((move) => move.color === color);
  const counts = emptyMoveCounts();
  if (sideMoves.length === 0) {
    return { moves: 0, counts, accuracy: null, averageCpLoss: null };
  }
  let totalDrop = 0;
  let totalCpLoss = 0;
  for (const move of sideMoves) {
    counts[move.classification] += 1;
    totalDrop += move.winPercentDrop;
    totalCpLoss += move.cpLoss;
  }
  return {
    moves: sideMoves.length,
    counts,
    accuracy: Math.min(100, Math.max(0, 100 - totalDrop / sideMoves.length)),
    averageCpLoss: Math.round(totalCpLoss / sideMoves.length),
  };
}

export function formatMoveLabel(move: {
  color: SideToMove;
  moveNumber: number;
  san: string;
}): string {
  return move.color === 'w'
    ? `${move.moveNumber}. ${move.san}`
    : `${move.moveNumber}... ${move.san}`;
}

export function classificationMark(classification: MoveClassification): string {
  if (classification === 'best') return '!';
  if (classification === 'inaccuracy') return '?';
  if (classification === 'mistake') return '?!';
  if (classification === 'blunder') return '??';
  return '';
}

export function bestMoveLabel(move: MoveEvalEntity): string | null {
  if (!move.bestMoveSan) return null;
  return formatMoveLabel({
    color: move.color,
    moveNumber: move.moveNumber,
    san: move.bestMoveSan,
  });
}

export function explainMistake(move: MoveEvalEntity): string {
  const best = bestMoveLabel(move);
  const withBest = (sentence: string) =>
    best ? `${sentence} — best was ${best}.` : `${sentence}.`;
  if (move.tags.includes('missed_mate')) return withBest('A forced mate was available');
  if (move.tags.includes('allowed_mate')) return withBest('This allows a forced mate');
  if (move.tags.includes('missed_capture')) return withBest('A capture was available');
  if (move.tags.includes('allowed_capture')) {
    return withBest('This leaves a capture for your opponent');
  }
  if (move.tags.includes('missed_fork')) return withBest('A fork was available');
  const prefix = best ? `Best was ${best}.` : 'A stronger move was available.';
  return `${prefix} It cost ${Math.round(move.winPercentDrop)}% win chance.`;
}

export function formatAccuracy(accuracy: number | null): string {
  if (accuracy === null) return '—';
  return `${clamp(accuracy, 0, 100).toFixed(1)}%`;
}

/**
 * Converts a UCI principal variation into SAN tokens, stopping at the first
 * illegal or malformed move.
 */
export function buildBestLine(fenBefore: string, uciLine: string[]): LineMove[] {
  let chess: Chess;
  try {
    chess = new Chess(fenBefore);
  } catch {
    return [];
  }

  const fields = fenBefore.trim().split(/\s+/);
  let moveNumber = Number(fields[5] ?? '1');
  if (!Number.isFinite(moveNumber) || moveNumber < 1) moveNumber = 1;
  let color: SideToMove = chess.turn();
  const line: LineMove[] = [];

  for (const uci of uciLine) {
    const parsed = parseUciMove(uci);
    if (!parsed) break;
    try {
      const moved = chess.move({
        from: parsed.from,
        to: parsed.to,
        promotion: parsed.promotion,
      });
      line.push({
        uci,
        san: moved.san,
        from: parsed.from,
        to: parsed.to,
        fenAfter: chess.fen(),
        moveNumber,
        color,
      });
    } catch {
      break;
    }
    if (color === 'b') moveNumber += 1;
    color = color === 'w' ? 'b' : 'w';
  }

  return line;
}

export function bestLineUci(move: MoveEvalEntity): string[] {
  if (move.bestLine && move.bestLine.length > 0) {
    return move.bestMove && move.bestLine[0] !== move.bestMove
      ? [move.bestMove]
      : [...move.bestLine];
  }
  return move.bestMove ? [move.bestMove] : [];
}

export function buildBestLineFromMove(move: MoveEvalEntity): LineMove[] {
  const line = bestLineUci(move);
  if (line.length === 0) return [];
  return buildBestLine(move.fenBefore, line);
}
