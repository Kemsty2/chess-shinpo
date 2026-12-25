import { describe, expect, it } from 'vitest';
import {
  MATE_CP,
  classificationFromDrop,
  computeMoveMetrics,
  scoreToCp,
  winPercentForSide,
} from './eval';

describe('scoreToCp', () => {
  it('passes centipawn values through and clamps extremes', () => {
    expect(scoreToCp({ type: 'cp', value: 42 })).toBe(42);
    expect(scoreToCp({ type: 'cp', value: -42 })).toBe(-42);
    expect(scoreToCp({ type: 'cp', value: MATE_CP + 500 })).toBe(MATE_CP);
    expect(scoreToCp({ type: 'cp', value: -MATE_CP - 500 })).toBe(-MATE_CP);
  });

  it('maps mate scores to the MATE_CP boundary', () => {
    expect(scoreToCp({ type: 'mate', value: 3 })).toBe(MATE_CP);
    expect(scoreToCp({ type: 'mate', value: -2 })).toBe(-MATE_CP);
    expect(scoreToCp({ type: 'mate', value: 0 })).toBe(-MATE_CP);
  });
});

describe('winPercentForSide', () => {
  it('is 50% at equality and symmetric for centipawns', () => {
    expect(winPercentForSide({ type: 'cp', value: 0 })).toBe(50);
    const positive = winPercentForSide({ type: 'cp', value: 100 });
    const negative = winPercentForSide({ type: 'cp', value: -100 });
    expect(positive).toBeGreaterThan(50);
    expect(negative).toBeLessThan(50);
    expect(positive + negative).toBeCloseTo(100, 5);
  });

  it('treats mate for the side to move as a win and mate against as a loss', () => {
    expect(winPercentForSide({ type: 'mate', value: 1 })).toBe(100);
    expect(winPercentForSide({ type: 'mate', value: 5 })).toBe(100);
    expect(winPercentForSide({ type: 'mate', value: -1 })).toBe(0);
    expect(winPercentForSide({ type: 'mate', value: 0 })).toBe(0);
  });
});

describe('classificationFromDrop', () => {
  it('uses the default win-percentage drop thresholds', () => {
    expect(classificationFromDrop(0, false)).toBe('good');
    expect(classificationFromDrop(9.99, false)).toBe('good');
    expect(classificationFromDrop(10, false)).toBe('inaccuracy');
    expect(classificationFromDrop(19.99, false)).toBe('inaccuracy');
    expect(classificationFromDrop(20, false)).toBe('mistake');
    expect(classificationFromDrop(29.99, false)).toBe('mistake');
    expect(classificationFromDrop(30, false)).toBe('blunder');
    expect(classificationFromDrop(100, false)).toBe('blunder');
  });

  it('always marks the engine best move as best and honors custom thresholds', () => {
    expect(classificationFromDrop(50, true)).toBe('best');
    expect(classificationFromDrop(0, true)).toBe('best');
    expect(classificationFromDrop(15, false, { inaccuracy: 5, mistake: 10, blunder: 15 })).toBe(
      'blunder',
    );
    expect(classificationFromDrop(7, false, { inaccuracy: 5, mistake: 10, blunder: 15 })).toBe(
      'inaccuracy',
    );
  });
});

describe('computeMoveMetrics', () => {
  it('scores an engine best move as a zero-loss best move', () => {
    const metrics = computeMoveMetrics({
      evalBefore: { type: 'cp', value: 30 },
      evalAfter: { type: 'cp', value: -30 },
      playedUci: 'e2e4',
      bestMove: 'e2e4',
    });

    expect(metrics).toMatchObject({
      playedBest: true,
      classification: 'best',
      cpLoss: 0,
    });
    expect(metrics.winPercentDrop).toBeCloseTo(0, 5);
    expect(metrics.moverWinPercentBefore).toBeCloseTo(metrics.moverWinPercentAfter, 5);
    expect(metrics.moverWinPercentBefore).toBeGreaterThan(50);
  });

  it('turns the after-position side-to-move score into the mover perspective', () => {
    const metrics = computeMoveMetrics({
      evalBefore: { type: 'cp', value: 200 },
      evalAfter: { type: 'cp', value: 0 },
      playedUci: 'g1f3',
      bestMove: 'd2d4',
    });

    expect(metrics.playedBest).toBe(false);
    expect(metrics.moverWinPercentBefore).toBeCloseTo(
      winPercentForSide({ type: 'cp', value: 200 }),
      5,
    );
    expect(metrics.moverWinPercentAfter).toBe(50);
    expect(metrics.winPercentDrop).toBeCloseTo(metrics.moverWinPercentBefore - 50, 5);
    expect(metrics.cpLoss).toBe(200);
    expect(metrics.classification).toBe('inaccuracy');
  });

  it('classifies a move that allows forced mate as a blunder', () => {
    const metrics = computeMoveMetrics({
      evalBefore: { type: 'cp', value: -20 },
      evalAfter: { type: 'mate', value: 2 },
      playedUci: 'g8f6',
      bestMove: 'e7e5',
    });

    expect(metrics.moverWinPercentBefore).toBeCloseTo(
      winPercentForSide({ type: 'cp', value: -20 }),
      5,
    );
    expect(metrics.moverWinPercentAfter).toBe(0);
    expect(metrics.winPercentDrop).toBeCloseTo(metrics.moverWinPercentBefore, 5);
    expect(metrics.cpLoss).toBe(9980);
    expect(metrics.classification).toBe('blunder');
  });

  it('treats delivering checkmate as a perfect best move', () => {
    const metrics = computeMoveMetrics({
      evalBefore: { type: 'mate', value: 1 },
      evalAfter: { type: 'mate', value: 0 },
      playedUci: 'd8h4',
      bestMove: 'd8h4',
    });

    expect(metrics.moverWinPercentBefore).toBe(100);
    expect(metrics.moverWinPercentAfter).toBe(100);
    expect(metrics.winPercentDrop).toBe(0);
    expect(metrics.cpLoss).toBe(0);
    expect(metrics.classification).toBe('best');
  });

  it('never reports a negative drop when the position improves', () => {
    const metrics = computeMoveMetrics({
      evalBefore: { type: 'cp', value: 0 },
      evalAfter: { type: 'cp', value: -200 },
      playedUci: 'e2e4',
      bestMove: null,
    });

    expect(metrics.playedBest).toBe(false);
    expect(metrics.winPercentDrop).toBe(0);
    expect(metrics.cpLoss).toBe(0);
    expect(metrics.classification).toBe('good');
  });
});
