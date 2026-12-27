import { Chess, type Square } from 'chess.js';
import { t, type TranslationKey } from '../../../i18n';
import { scoreToCp } from '../eval';
import { createsFork, isSacrifice, PIECE_VALUES } from '../tactics';
import type { EngineScore } from '../types';
import { parseUciMove } from '../uci';
import type { SideToMove } from '../summary';

export interface MoveIdea {
  id: string;
  label: string;
}

const PIECE_KEYS: Record<string, TranslationKey> = {
  p: 'common.board.pieces.p',
  n: 'common.board.pieces.n',
  b: 'common.board.pieces.b',
  r: 'common.board.pieces.r',
  q: 'common.board.pieces.q',
  k: 'common.board.pieces.k',
};

function pieceName(type: string): string {
  const key = PIECE_KEYS[type];
  return key ? t(key) : type;
}

function sideName(white: boolean): string {
  return t(white ? 'common.colors.white' : 'common.colors.black');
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
    ideas.push({ id: 'checkmate', label: t('review.live.idea.checkmate') });
  } else if (chess.isCheck()) {
    ideas.push({ id: 'check', label: t('review.live.idea.check') });
  }
  if (capturedType) {
    ideas.push({
      id: 'capture',
      label: t('review.live.idea.captures', { piece: pieceName(capturedType) }),
    });
  }
  if (parsed.promotion) {
    ideas.push({
      id: 'promotion',
      label: t('review.live.idea.promotion', { piece: pieceName(parsed.promotion) }),
    });
  }
  if (createsFork(fen, uci)) {
    ideas.push({ id: 'fork', label: t('review.live.idea.fork') });
  }
  if (isSacrifice(fen, uci)) {
    ideas.push({ id: 'sacrifice', label: t('review.live.idea.sacrifice') });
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
      label: t('review.live.idea.attacks', {
        piece: pieceName(piece.type),
        square: piece.square,
      }),
    });
  }

  return ideas;
}

/** Human-readable summary of an engine score from White's perspective. */
export function describeEvaluation(score: EngineScore, sideToMove: SideToMove): string {
  if (score.type === 'mate') {
    if (score.value === 0) {
      return t('review.live.eval.winsByCheckmate', {
        side: sideName(sideToMove === 'b'),
      });
    }
    const whiteMate = sideToMove === 'w' ? score.value : -score.value;
    return t('review.live.eval.mateIn', {
      side: sideName(whiteMate > 0),
      count: Math.abs(score.value),
    });
  }
  const whiteCp = sideToMove === 'w' ? scoreToCp(score) : -scoreToCp(score);
  const absolute = Math.abs(whiteCp);
  if (absolute < 30) return t('review.live.eval.equal');
  const side = sideName(whiteCp > 0);
  if (absolute < 100) return t('review.live.eval.slightlyBetter', { side });
  if (absolute < 300) return t('review.live.eval.better', { side });
  return t('review.live.eval.winning', { side });
}
