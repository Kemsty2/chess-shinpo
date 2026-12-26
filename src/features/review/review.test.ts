import { describe, expect, it } from 'vitest';
import type { MoveEvalEntity } from '../../db/database';
import {
  TAG_LABELS,
  bestMoveLabel,
  buildBestLine,
  buildBestLineFromMove,
  buildEvalSeries,
  classificationMark,
  explainMistake,
  formatAccuracy,
  formatEval,
  formatMoveLabel,
  getMistakeMoves,
  getPositionEvaluation,
  isSevereClassification,
  summarizeMovesForSide,
  toWhiteCp,
  toWhiteWinPercent,
} from './review';

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

function move(overrides: Partial<MoveEvalEntity> = {}): MoveEvalEntity {
  return {
    gameId: 'game-1',
    ply: 1,
    moveNumber: 1,
    color: 'w',
    san: 'e4',
    uci: 'e2e4',
    from: 'e2',
    to: 'e4',
    fenBefore: START_FEN,
    fenAfter: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
    evalBefore: { type: 'cp', value: 30 },
    evalAfter: { type: 'cp', value: -20 },
    bestMove: 'e2e4',
    bestMoveSan: 'e4',
    playedBest: true,
    moverWinPercentBefore: 52,
    moverWinPercentAfter: 52,
    winPercentDrop: 0,
    cpLoss: 0,
    classification: 'best',
    tags: [],
    depth: 12,
    ...overrides,
  };
}

describe('evaluation formatting', () => {
  it('converts scores to white perspective', () => {
    expect(toWhiteCp({ type: 'cp', value: 35 }, 'w')).toBe(35);
    expect(toWhiteCp({ type: 'cp', value: 35 }, 'b')).toBe(-35);
    expect(toWhiteCp({ type: 'mate', value: 3 }, 'w')).toBe(10_000);
    expect(toWhiteCp({ type: 'mate', value: 3 }, 'b')).toBe(-10_000);
    expect(toWhiteWinPercent({ type: 'cp', value: 0 }, 'w')).toBe(50);
    expect(toWhiteWinPercent({ type: 'cp', value: 0 }, 'b')).toBe(50);
    expect(toWhiteWinPercent({ type: 'mate', value: 2 }, 'w')).toBe(100);
    expect(toWhiteWinPercent({ type: 'mate', value: 2 }, 'b')).toBe(0);
  });

  it('formats centipawn and mate scores', () => {
    expect(formatEval({ type: 'cp', value: 35 }, 'w')).toBe('+0.35');
    expect(formatEval({ type: 'cp', value: 35 }, 'b')).toBe('-0.35');
    expect(formatEval({ type: 'cp', value: -120 }, 'w')).toBe('-1.20');
    expect(formatEval({ type: 'cp', value: 0 }, 'w')).toBe('0.00');
    expect(formatEval({ type: 'mate', value: 3 }, 'w')).toBe('+M3');
    expect(formatEval({ type: 'mate', value: 2 }, 'b')).toBe('-M2');
    expect(formatEval({ type: 'mate', value: 0 }, 'b')).toBe('+M0');
    expect(formatEval({ type: 'mate', value: 0 }, 'w')).toBe('-M0');
    expect(formatEval(null, 'w')).toBe('—');
  });

  it('finds the evaluation for a position at a given ply', () => {
    const first = move();
    const second = move({
      ply: 2,
      moveNumber: 1,
      color: 'b',
      san: 'e5',
      uci: 'e7e5',
      fenBefore: first.fenAfter,
      evalBefore: { type: 'cp', value: -20 },
      evalAfter: { type: 'cp', value: 15 },
    });
    const moves = [first, second];

    expect(getPositionEvaluation(moves, 0)).toEqual({
      score: first.evalBefore,
      sideToMove: 'w',
    });
    expect(getPositionEvaluation(moves, 1)).toEqual({
      score: first.evalAfter,
      sideToMove: 'b',
    });
    expect(getPositionEvaluation(moves, 2)).toEqual({
      score: second.evalAfter,
      sideToMove: 'w',
    });
    expect(getPositionEvaluation(moves, 3)).toBeNull();
    expect(getPositionEvaluation([], 0)).toBeNull();
  });

  it('builds a white-perspective win-percentage series', () => {
    const first = move();
    const second = move({
      ply: 2,
      moveNumber: 1,
      color: 'b',
      san: 'e5',
      uci: 'e7e5',
      classification: 'blunder',
      evalBefore: { type: 'cp', value: -20 },
      evalAfter: { type: 'mate', value: 1 },
    });

    const series = buildEvalSeries([first, second]);
    expect(series).toHaveLength(3);
    expect(series[0]).toMatchObject({ ply: 0, classification: null });
    expect(series[0]?.whiteWinPercent).toBeGreaterThan(50);
    expect(series[1]?.ply).toBe(1);
    expect(series[1]?.whiteWinPercent).toBeGreaterThan(50);
    expect(series[1]?.classification).toBe('best');
    // move 2 is black; evalAfter is from White's POV, so mate for White is 100%.
    expect(series[2]).toMatchObject({ ply: 2, whiteWinPercent: 100, classification: 'blunder' });

    expect(buildEvalSeries([])).toEqual([{ ply: 0, whiteWinPercent: 50, classification: null }]);
  });

  it('formats accuracy values', () => {
    expect(formatAccuracy(null)).toBe('—');
    expect(formatAccuracy(88.56)).toBe('88.6%');
    expect(formatAccuracy(120)).toBe('100.0%');
    expect(formatAccuracy(-5)).toBe('0.0%');
  });
});

describe('move classification helpers', () => {
  it('identifies and filters severe moves', () => {
    expect(isSevereClassification('brilliant')).toBe(false);
    expect(isSevereClassification('great')).toBe(false);
    expect(isSevereClassification('tricky')).toBe(false);
    expect(isSevereClassification('best')).toBe(false);
    expect(isSevereClassification('excellent')).toBe(false);
    expect(isSevereClassification('good')).toBe(false);
    expect(isSevereClassification('book')).toBe(false);
    expect(isSevereClassification('inaccuracy')).toBe(true);
    expect(isSevereClassification('mistake')).toBe(true);
    expect(isSevereClassification('miss')).toBe(true);
    expect(isSevereClassification('blunder')).toBe(true);

    const moves = [
      move({ ply: 1, color: 'w', classification: 'best' }),
      move({ ply: 2, color: 'b', classification: 'inaccuracy' }),
      move({ ply: 3, color: 'w', classification: 'mistake' }),
      move({ ply: 4, color: 'b', classification: 'blunder' }),
      move({ ply: 5, color: 'w', classification: 'inaccuracy' }),
    ];
    expect(getMistakeMoves(moves).map((entry) => entry.ply)).toEqual([2, 3, 4, 5]);
    expect(getMistakeMoves(moves, 'w').map((entry) => entry.ply)).toEqual([3, 5]);
    expect(getMistakeMoves(moves, 'b').map((entry) => entry.ply)).toEqual([2, 4]);
  });

  it('summarizes counts, accuracy and cp loss for only one side', () => {
    const moves = [
      move({
        ply: 1,
        color: 'w',
        classification: 'best',
        winPercentDrop: 0,
        cpLoss: 0,
        evalBefore: { type: 'cp', value: 20 },
        evalAfter: { type: 'cp', value: -20 },
      }),
      move({ ply: 2, color: 'b', classification: 'blunder', winPercentDrop: 50, cpLoss: 500 }),
      move({
        ply: 3,
        color: 'w',
        classification: 'mistake',
        winPercentDrop: 24,
        cpLoss: 220,
        evalBefore: { type: 'cp', value: 100 },
        evalAfter: { type: 'cp', value: -40 },
      }),
      move({ ply: 4, color: 'b', classification: 'best', winPercentDrop: 0, cpLoss: 0 }),
      move({
        ply: 5,
        color: 'w',
        classification: 'inaccuracy',
        winPercentDrop: 12,
        cpLoss: 110,
        evalBefore: { type: 'cp', value: 40 },
        evalAfter: { type: 'cp', value: 20 },
      }),
    ];

    const white = summarizeMovesForSide(moves, 'w');
    expect(white).toMatchObject({
      moves: 3,
      counts: {
        brilliant: 0,
        great: 0,
        tricky: 0,
        best: 1,
        excellent: 0,
        good: 0,
        book: 0,
        inaccuracy: 1,
        mistake: 1,
        miss: 0,
        blunder: 0,
      },
      averageCpLoss: 110,
    });
    expect(white.accuracy).toBeCloseTo(71.5564, 3);
    expect(summarizeMovesForSide([], 'w')).toEqual({
      moves: 0,
      counts: {
        brilliant: 0,
        great: 0,
        tricky: 0,
        best: 0,
        excellent: 0,
        good: 0,
        book: 0,
        inaccuracy: 0,
        mistake: 0,
        miss: 0,
        blunder: 0,
      },
      accuracy: null,
      averageCpLoss: null,
    });
  });

  it('formats move labels, marks and best moves', () => {
    expect(formatMoveLabel({ color: 'w', moveNumber: 5, san: 'Bxf7+' })).toBe('5. Bxf7+');
    expect(formatMoveLabel({ color: 'b', moveNumber: 11, san: 'Qd6' })).toBe('11... Qd6');
    expect(classificationMark('brilliant')).toBe('!!');
    expect(classificationMark('great')).toBe('!');
    expect(classificationMark('tricky')).toBe('!?');
    expect(classificationMark('best')).toBe('★');
    expect(classificationMark('excellent')).toBe('+');
    expect(classificationMark('good')).toBe('');
    expect(classificationMark('book')).toBe('B');
    expect(classificationMark('inaccuracy')).toBe('?');
    expect(classificationMark('mistake')).toBe('?!');
    expect(classificationMark('miss')).toBe('×');
    expect(classificationMark('blunder')).toBe('??');
    expect(bestMoveLabel(move({ bestMoveSan: 'd4' }))).toBe('1. d4');
    expect(bestMoveLabel(move({ color: 'b', moveNumber: 5, bestMoveSan: 'Nf6' }))).toBe('5... Nf6');
    expect(bestMoveLabel(move({ bestMoveSan: null }))).toBeNull();
  });

  it('explains common mistake tags in coach language', () => {
    expect(TAG_LABELS.missed_capture).toBe('Missed capture');
    expect(
      explainMistake(move({ tags: ['missed_mate'], bestMoveSan: 'd4', winPercentDrop: 42 })),
    ).toBe('A forced mate was available — best was 1. d4.');
    expect(explainMistake(move({ tags: ['allowed_mate'], bestMoveSan: null }))).toBe(
      'This allows a forced mate.',
    );
    expect(explainMistake(move({ tags: ['missed_capture'], bestMoveSan: 'd4' }))).toBe(
      'A capture was available — best was 1. d4.',
    );
    expect(explainMistake(move({ tags: ['allowed_capture'], bestMoveSan: 'd4' }))).toBe(
      'This leaves a capture for your opponent — best was 1. d4.',
    );
    expect(explainMistake(move({ tags: ['missed_fork'], bestMoveSan: null }))).toBe(
      'A fork was available.',
    );
    expect(explainMistake(move({ tags: [], bestMoveSan: 'd4', winPercentDrop: 24.6 }))).toBe(
      'Best was 1. d4. It cost 25% win chance.',
    );
    expect(explainMistake(move({ tags: [], bestMoveSan: null, winPercentDrop: 12 }))).toBe(
      'A stronger move was available. It cost 12% win chance.',
    );
  });
});

describe('best line helpers', () => {
  it('converts a UCI principal variation to SAN with move numbers', () => {
    const line = buildBestLine(START_FEN, ['e2e4', 'e7e5', 'g1f3']);
    expect(line).toEqual([
      {
        uci: 'e2e4',
        san: 'e4',
        from: 'e2',
        to: 'e4',
        fenAfter: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
        moveNumber: 1,
        color: 'w',
      },
      {
        uci: 'e7e5',
        san: 'e5',
        from: 'e7',
        to: 'e5',
        fenAfter: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2',
        moveNumber: 1,
        color: 'b',
      },
      {
        uci: 'g1f3',
        san: 'Nf3',
        from: 'g1',
        to: 'f3',
        fenAfter: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2',
        moveNumber: 2,
        color: 'w',
      },
    ]);
  });

  it('stops at the first illegal or malformed move', () => {
    expect(buildBestLine(START_FEN, ['e2e4', 'e7e5', 'e2e4', 'd7d5'])).toHaveLength(2);
    expect(buildBestLine('not a fen', ['e2e4'])).toEqual([]);
    expect(buildBestLine(START_FEN, [])).toEqual([]);
  });

  it('builds lines from stored evaluation rows and falls back to the best move', () => {
    expect(
      buildBestLineFromMove(move({ bestMove: 'e2e4', bestLine: ['e2e4', 'e7e5'] })).map(
        (entry) => entry.san,
      ),
    ).toEqual(['e4', 'e5']);

    expect(
      buildBestLineFromMove(move({ bestMove: 'e2e4', bestLine: undefined })).map(
        (entry) => entry.san,
      ),
    ).toEqual(['e4']);

    expect(
      buildBestLineFromMove(move({ bestMove: 'd2d4', bestLine: ['e2e4', 'e7e5'] })).map(
        (entry) => entry.san,
      ),
    ).toEqual(['d4']);

    expect(buildBestLineFromMove(move({ bestMove: null, bestLine: undefined }))).toEqual([]);
  });
});
