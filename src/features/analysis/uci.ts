import type { EngineScore } from './types';

export interface UciInfo {
  depth?: number;
  seldepth?: number;
  multipv?: number;
  score?: EngineScore;
  pv?: string[];
}

export interface BestMoveInfo {
  bestMove: string | null;
  ponder: string | null;
}

export type PromotionPiece = 'q' | 'r' | 'b' | 'n';

export interface UciMoveParts {
  from: string;
  to: string;
  promotion?: PromotionPiece;
}

const UCI_MOVE_PATTERN = /^[a-h][1-8][a-h][1-8][qrbn]?$/;
const PROMOTION_PATTERN = /^[qrbn]$/;

function readInteger(tokens: string[], index: number): number | null {
  const raw = tokens[index];
  if (raw === undefined || !/^-?\d+$/.test(raw)) return null;
  const value = Number(raw);
  return Number.isSafeInteger(value) ? value : null;
}

/**
 * Parses one UCI `info` line. `score` is returned from the engine's
 * side-to-move perspective. `info string` lines and lines with no useful
 * fields return null.
 */
export function parseInfoLine(line: string): UciInfo | null {
  const trimmed = line.trim();
  const tokens = trimmed.split(/\s+/);
  if (tokens[0] !== 'info' || tokens.length < 2 || tokens[1] === 'string') return null;

  const info: UciInfo = {};
  let index = 1;
  while (index < tokens.length) {
    const token = tokens[index];
    if (token === 'depth') {
      const value = readInteger(tokens, index + 1);
      if (value !== null) info.depth = value;
      index += 2;
      continue;
    }
    if (token === 'seldepth') {
      const value = readInteger(tokens, index + 1);
      if (value !== null) info.seldepth = value;
      index += 2;
      continue;
    }
    if (token === 'multipv') {
      const value = readInteger(tokens, index + 1);
      if (value !== null) info.multipv = value;
      index += 2;
      continue;
    }
    if (token === 'score') {
      const kind = tokens[index + 1];
      const value = readInteger(tokens, index + 2);
      if ((kind === 'cp' || kind === 'mate') && value !== null) {
        info.score = { type: kind, value };
      }
      index += 3;
      const bound = tokens[index];
      if (bound === 'lowerbound' || bound === 'upperbound') index += 1;
      continue;
    }
    if (token === 'pv') {
      const pv: string[] = [];
      for (let cursor = index + 1; cursor < tokens.length; cursor += 1) {
        const move = tokens[cursor];
        if (move === undefined || !UCI_MOVE_PATTERN.test(move)) break;
        pv.push(move);
      }
      if (pv.length > 0) info.pv = pv;
      break;
    }
    index += 1;
  }

  return Object.keys(info).length > 0 ? info : null;
}

export function parseBestMove(line: string): BestMoveInfo | null {
  const match = /^bestmove\s+(\S+)(?:\s+ponder\s+(\S+))?\s*$/.exec(line.trim());
  if (!match) return null;
  const move = match[1];
  if (!move) return null;
  if (move !== '(none)' && !UCI_MOVE_PATTERN.test(move)) return null;
  return {
    bestMove: move === '(none)' ? null : move,
    ponder: match[2] ?? null,
  };
}

export function parseUciMove(uci: string): UciMoveParts | null {
  if (!UCI_MOVE_PATTERN.test(uci)) return null;
  const from = uci.slice(0, 2);
  const to = uci.slice(2, 4);
  const promotion = uci.length === 5 ? uci.slice(4) : '';
  if (promotion !== '' && !PROMOTION_PATTERN.test(promotion)) return null;
  return promotion === '' ? { from, to } : { from, to, promotion: promotion as PromotionPiece };
}
