import { describe, expect, it } from 'vitest';
import {
  MATE_CP,
  accuracyFromMoveAccuracies,
  classificationFromDrop,
  computeMoveMetrics,
  moveAccuracyFromEvals,
  moveAccuracyFromLoss,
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

describe('moveAccuracyFromLoss', () => {
  it('maps win-percentage loss through the APEX accuracy curve', () => {
    expect(moveAccuracyFromLoss(0)).toBe(100);
    expect(moveAccuracyFromLoss(-5)).toBe(100);
    expect(moveAccuracyFromLoss(3.85)).toBeCloseTo(66.48, 1);
    expect(moveAccuracyFromLoss(7.7)).toBeCloseTo(34.41, 1);
    expect(moveAccuracyFromLoss(100)).toBeLessThan(1);
  });
});

describe('moveAccuracyFromEvals', () => {
  it('scores a zero-loss move and a half-pawn loss', () => {
    expect(moveAccuracyFromEvals({ type: 'cp', value: 20 }, { type: 'cp', value: -20 })).toBe(100);
    expect(moveAccuracyFromEvals({ type: 'cp', value: 0 }, { type: 'cp', value: 50 })).toBeCloseTo(
      66.48,
      1,
    );
  });

  it('treats delivering checkmate as perfect and allowing mate as near zero', () => {
    expect(moveAccuracyFromEvals({ type: 'mate', value: 1 }, { type: 'mate', value: 0 })).toBe(100);
    expect(
      moveAccuracyFromEvals({ type: 'cp', value: 10 }, { type: 'mate', value: 1 }),
    ).toBeLessThan(1);
  });
});

describe('accuracyFromMoveAccuracies', () => {
  it('returns null without moves and 100 for all-perfect moves', () => {
    expect(accuracyFromMoveAccuracies([])).toBeNull();
    expect(accuracyFromMoveAccuracies([100, 100])).toBe(100);
  });

  it('pulls the game score down more than a plain average when a move is poor', () => {
    const accuracies = [100, 100, 100, 100, 1];
    expect(accuracyFromMoveAccuracies(accuracies)).toBeCloseTo(64.78, 1);
  });

  it('matches the chess.com-style reference accuracy on a game with small slips', () => {
    const evaluations: Array<
      [Parameters<typeof moveAccuracyFromEvals>[0], Parameters<typeof moveAccuracyFromEvals>[1]]
    > = [
      [
        { type: 'cp', value: 29 },
        { type: 'cp', value: -36 },
      ],
      [
        { type: 'cp', value: 34 },
        { type: 'cp', value: 0 },
      ],
      [
        { type: 'cp', value: 47 },
        { type: 'cp', value: -63 },
      ],
      [
        { type: 'cp', value: 238 },
        { type: 'cp', value: -239 },
      ],
      [
        { type: 'cp', value: 214 },
        { type: 'cp', value: -157 },
      ],
      [
        { type: 'cp', value: 322 },
        { type: 'cp', value: -330 },
      ],
      [
        { type: 'cp', value: 333 },
        { type: 'cp', value: -335 },
      ],
      [
        { type: 'cp', value: 499 },
        { type: 'cp', value: -448 },
      ],
      [
        { type: 'cp', value: 452 },
        { type: 'cp', value: -342 },
      ],
      [
        { type: 'cp', value: 342 },
        { type: 'cp', value: -347 },
      ],
      [
        { type: 'cp', value: 475 },
        { type: 'cp', value: -501 },
      ],
      [
        { type: 'cp', value: 504 },
        { type: 'cp', value: -500 },
      ],
      [
        { type: 'cp', value: 577 },
        { type: 'cp', value: -620 },
      ],
      [
        { type: 'cp', value: 688 },
        { type: 'cp', value: -559 },
      ],
      [
        { type: 'cp', value: 843 },
        { type: 'cp', value: -684 },
      ],
      [
        { type: 'cp', value: 2527 },
        { type: 'mate', value: -9 },
      ],
      [
        { type: 'mate', value: 1 },
        { type: 'mate', value: 0 },
      ],
    ];
    const accuracies = evaluations.map(([before, after]) => moveAccuracyFromEvals(before, after));
    expect(accuracyFromMoveAccuracies(accuracies)).toBeCloseTo(87.0, 1);
  });
});

describe('classificationFromDrop', () => {
  it('uses the default win-percentage drop thresholds', () => {
    expect(classificationFromDrop(0, false)).toBe('excellent');
    expect(classificationFromDrop(2, false)).toBe('excellent');
    expect(classificationFromDrop(2.01, false)).toBe('good');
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
    expect(
      classificationFromDrop(15, false, {
        excellent: 2,
        inaccuracy: 5,
        mistake: 10,
        miss: 13,
        blunder: 15,
      }),
    ).toBe('blunder');
    expect(
      classificationFromDrop(7, false, {
        excellent: 2,
        inaccuracy: 5,
        mistake: 10,
        miss: 13,
        blunder: 15,
      }),
    ).toBe('inaccuracy');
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
    expect(metrics.classification).toBe('excellent');
  });
});
