import { Chess, type Square } from 'chess.js';
import { t } from '../../../i18n';
import type { SideToMove } from '../summary';
import type { PromotionPiece } from '../uci';
import { normalizeFen } from '../fen';

export interface LiveMove {
  from: string;
  to: string;
  uci: string;
  san: string;
  fenAfter: string;
  color: SideToMove;
  moveNumber: number;
  promotion?: PromotionPiece;
}

export interface LivePositionStatus {
  sideToMove: SideToMove;
  inCheck: boolean;
  isCheckmate: boolean;
  isStalemate: boolean;
  isDraw: boolean;
  isOver: boolean;
  label: string;
}

function loadPosition(fen: string): Chess | null {
  try {
    return new Chess(fen);
  } catch {
    return null;
  }
}

export function isValidLiveFen(fen: string): boolean {
  return normalizeFen(fen) !== null;
}

export function getLiveMoveNumber(fen: string): number {
  const fields = fen.trim().split(/\s+/);
  const moveNumber = Number(fields[5] ?? '1');
  return Number.isInteger(moveNumber) && moveNumber >= 1 ? moveNumber : 1;
}

/** Legal destination squares for one piece, sorted for stable UI/tests. */
export function legalLiveDestinations(fen: string, square: string): string[] {
  const chess = loadPosition(fen);
  if (!chess) return [];
  try {
    const moves = chess.moves({ square: square as Square, verbose: true });
    return [...new Set(moves.map((move) => move.to))].sort();
  } catch {
    return [];
  }
}

/** Resolves a free board move, auto-promoting to a queen when offered. */
export function applyLiveMove(fen: string, from: string, to: string): LiveMove | null {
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
      color: played.color,
      moveNumber: getLiveMoveNumber(fen),
      ...(promotion ? { promotion } : {}),
    };
  } catch {
    return null;
  }
}

export function getLivePositionStatus(fen: string): LivePositionStatus {
  const chess = loadPosition(fen);
  if (!chess) {
    return {
      sideToMove: 'w',
      inCheck: false,
      isCheckmate: false,
      isStalemate: false,
      isDraw: false,
      isOver: false,
      label: t('review.live.turn.moving', { side: t('common.colors.white') }),
    };
  }
  const sideToMove = chess.turn();
  const inCheck = chess.isCheck();
  const isCheckmate = chess.isCheckmate();
  const isStalemate = chess.isStalemate();
  const isDraw = chess.isDraw();
  const moverName = sideToMove === 'w' ? t('common.colors.white') : t('common.colors.black');
  let label: string;
  if (isCheckmate) {
    const winnerName = sideToMove === 'w' ? t('common.colors.black') : t('common.colors.white');
    label = t('review.live.status.checkmate', { side: winnerName });
  } else if (isStalemate) {
    label = t('review.live.status.stalemate');
  } else if (isDraw) {
    label = t('review.live.status.draw');
  } else if (inCheck) {
    label = t('review.live.status.check', { side: moverName });
  } else {
    label = t('review.live.turn.moving', { side: moverName });
  }
  return {
    sideToMove,
    inCheck,
    isCheckmate,
    isStalemate,
    isDraw,
    isOver: isCheckmate || isDraw,
    label,
  };
}
