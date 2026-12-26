import { describe, expect, it } from 'vitest';
import {
  applyLiveMove,
  getLiveMoveNumber,
  getLivePositionStatus,
  isValidLiveFen,
  legalLiveDestinations,
} from './liveChess';
import { STARTING_FEN } from './liveParams';

const CHECKMATE_FEN = 'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3';
const CHECK_FEN = '4k3/8/8/8/8/8/4R3/4K3 b - - 0 1';
const STALEMATE_FEN = 'k7/8/1QK5/8/8/8/8/8 b - - 0 1';
const KINGS_ONLY_FEN = '8/8/8/8/8/8/8/K6k w - - 0 1';

describe('live chess helpers', () => {
  it('validates FENs and reads legal destinations', () => {
    expect(isValidLiveFen(STARTING_FEN)).toBe(true);
    expect(isValidLiveFen('bad fen')).toBe(false);
    expect(legalLiveDestinations(STARTING_FEN, 'e2')).toEqual(['e3', 'e4']);
    expect(legalLiveDestinations(STARTING_FEN, 'e7')).toEqual([]);
    expect(legalLiveDestinations('bad', 'e2')).toEqual([]);
    expect(getLiveMoveNumber('8/8/8/8/8/8/8/K6k w - - 0 14')).toBe(14);
    expect(getLiveMoveNumber('8/8/8/8/8/8/8/K6k w - - 0 x')).toBe(1);
  });

  it('applies legal moves for either side and auto-promotes to a queen', () => {
    const first = applyLiveMove(STARTING_FEN, 'e2', 'e4');
    expect(first).toMatchObject({
      from: 'e2',
      to: 'e4',
      san: 'e4',
      color: 'w',
      moveNumber: 1,
      uci: 'e2e4',
    });
    expect(first?.fenAfter).toContain('4P3');
    expect(first?.promotion).toBeUndefined();

    const reply = applyLiveMove(first?.fenAfter ?? '', 'e7', 'e5');
    expect(reply).toMatchObject({ san: 'e5', color: 'b', moveNumber: 1 });

    const promotionFen = '8/P6k/8/8/8/8/8/7K w - - 0 1';
    const promotion = applyLiveMove(promotionFen, 'a7', 'a8');
    expect(promotion).toMatchObject({
      san: 'a8=Q',
      uci: 'a7a8q',
      promotion: 'q',
      color: 'w',
    });
    expect(promotion?.fenAfter.startsWith('Q7/7k')).toBe(true);

    expect(applyLiveMove(STARTING_FEN, 'e7', 'e5')).toBeNull();
    expect(applyLiveMove(STARTING_FEN, 'e2', 'e5')).toBeNull();
    expect(applyLiveMove('bad', 'e2', 'e4')).toBeNull();
  });

  it('reports turn, check, checkmate and draw states', () => {
    expect(getLivePositionStatus(STARTING_FEN)).toMatchObject({
      sideToMove: 'w',
      inCheck: false,
      isOver: false,
      label: 'White to move',
    });
    expect(getLivePositionStatus(CHECK_FEN)).toMatchObject({
      sideToMove: 'b',
      inCheck: true,
      isOver: false,
      label: 'Check · Black to move',
    });
    expect(getLivePositionStatus(CHECKMATE_FEN)).toMatchObject({
      sideToMove: 'w',
      inCheck: true,
      isCheckmate: true,
      isOver: true,
      label: 'Checkmate · Black wins',
    });
    expect(getLivePositionStatus(STALEMATE_FEN)).toMatchObject({
      isStalemate: true,
      isDraw: true,
      isOver: true,
      label: 'Draw · Stalemate',
    });
    expect(getLivePositionStatus(KINGS_ONLY_FEN)).toMatchObject({
      isDraw: true,
      isOver: true,
      label: 'Draw',
    });
    expect(getLivePositionStatus('bad')).toMatchObject({
      sideToMove: 'w',
      isOver: false,
      label: 'White to move',
    });
  });
});
