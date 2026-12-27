import { describe, expect, it } from 'vitest';
import {
  MOVE_CLASSIFICATION_LABELS,
  MOVE_CLASSIFICATION_MARKS,
  MOVE_CLASSIFICATION_SYMBOLS,
  classificationFromDrop,
  classificationMark,
  classifyMove,
  type MoveClassificationInput,
} from './classification';
import { DEFAULT_CLASSIFICATION_THRESHOLDS, MOVE_CLASSIFICATIONS } from './types';

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

function input(overrides: Partial<MoveClassificationInput> = {}): MoveClassificationInput {
  return {
    fenBefore: START_FEN,
    fenAfter: START_FEN,
    playedUci: 'e2e4',
    bestMove: 'e2e4',
    evalBefore: { type: 'cp', value: 0 },
    evalAfter: { type: 'cp', value: 0 },
    moverWinPercentBefore: 50,
    moverWinPercentAfter: 50,
    winPercentDrop: 0,
    playedBest: true,
    ...overrides,
  };
}

describe('classification metadata', () => {
  it('defines labels, symbols and marks for every classification', () => {
    for (const classification of MOVE_CLASSIFICATIONS) {
      expect(MOVE_CLASSIFICATION_LABELS[classification].length).toBeGreaterThan(0);
      expect(MOVE_CLASSIFICATION_SYMBOLS[classification]).toBeDefined();
      expect(MOVE_CLASSIFICATION_MARKS[classification]).toBe(
        classification === 'good' ? '' : MOVE_CLASSIFICATION_SYMBOLS[classification],
      );
      expect(classificationMark(classification)).toBe(MOVE_CLASSIFICATION_MARKS[classification]);
    }
  });
});

describe('classifyMove', () => {
  it('labels book moves ahead of engine-best praise', () => {
    expect(classifyMove(input({ isBook: true }))).toBe('book');
    expect(
      classifyMove(
        input({
          isBook: true,
          winPercentDrop: 35,
          playedBest: false,
        }),
      ),
    ).toBe('blunder');
  });

  it('labels best, brilliant, great and excellent moves', () => {
    expect(classifyMove(input())).toBe('best');
    expect(classifyMove(input({ fenBefore: undefined, fenAfter: undefined }))).toBe('best');

    const sacrifice = input({
      fenBefore: '4k3/8/7p/8/8/5N2/8/4K3 w - - 0 1',
      playedUci: 'f3g5',
      bestMove: 'f3g5',
    });
    expect(classifyMove(sacrifice)).toBe('brilliant');
    expect(
      classifyMove({
        ...sacrifice,
        moverWinPercentBefore: 99,
        moverWinPercentAfter: 99,
      }),
    ).toBe('best');
    expect(
      classifyMove({
        ...sacrifice,
        moverWinPercentAfter: 40,
      }),
    ).toBe('best');

    const fork = input({
      fenBefore: 'r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1',
      playedUci: 'b5c7',
      bestMove: 'b5c7',
    });
    expect(classifyMove(fork)).toBe('great');

    const winningCapture = input({
      fenBefore: '4k3/8/8/8/8/1r6/8/2N1K3 w - - 0 1',
      playedUci: 'c1b3',
      bestMove: 'c1b3',
    });
    expect(classifyMove(winningCapture)).toBe('great');

    const promotion = input({
      fenBefore: '4k3/P7/8/8/8/8/8/4K3 w - - 0 1',
      playedUci: 'a7a8q',
      bestMove: 'a7a8q',
    });
    expect(classifyMove(promotion)).toBe('great');

    const mate = input({
      fenBefore: '6k1/5ppp/8/8/8/8/8/R3K3 w Q - 0 1',
      playedUci: 'a1a8',
      bestMove: 'a1a8',
      evalBefore: { type: 'mate', value: 1 },
      evalAfter: { type: 'mate', value: 0 },
      moverWinPercentBefore: 100,
      moverWinPercentAfter: 100,
    });
    expect(classifyMove(mate)).toBe('best');

    expect(classifyMove(input({ playedBest: false, bestMove: 'd2d4', winPercentDrop: 0 }))).toBe(
      'excellent',
    );
    expect(classifyMove(input({ playedBest: false, bestMove: 'd2d4', winPercentDrop: 5 }))).toBe(
      'good',
    );
  });

  it('labels tricky non-best moves that fork or sacrifice safely', () => {
    expect(
      classifyMove(
        input({
          fenBefore: 'r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1',
          playedUci: 'b5c7',
          bestMove: 'e1e2',
          playedBest: false,
          winPercentDrop: 0,
        }),
      ),
    ).toBe('tricky');
    expect(
      classifyMove(
        input({
          fenBefore: '4k3/8/7p/8/8/5N2/8/4K3 w - - 0 1',
          playedUci: 'f3g5',
          bestMove: 'e1e2',
          playedBest: false,
          winPercentDrop: 0,
          moverWinPercentAfter: 50,
        }),
      ),
    ).toBe('tricky');
    expect(
      classifyMove(
        input({
          fenBefore: '4k3/8/7p/8/8/5N2/8/4K3 w - - 0 1',
          playedUci: 'f3g5',
          bestMove: 'e1e2',
          playedBest: false,
          winPercentDrop: 0,
          moverWinPercentAfter: 40,
        }),
      ),
    ).toBe('excellent');
  });

  it('labels inaccuracy, mistake, miss and blunder', () => {
    expect(
      classifyMove(input({ playedBest: false, winPercentDrop: 10, moverWinPercentBefore: 50 })),
    ).toBe('inaccuracy');
    expect(
      classifyMove(input({ playedBest: false, winPercentDrop: 20, moverWinPercentBefore: 50 })),
    ).toBe('mistake');
    expect(
      classifyMove(input({ playedBest: false, winPercentDrop: 30, moverWinPercentBefore: 50 })),
    ).toBe('blunder');

    expect(
      classifyMove(
        input({
          playedBest: false,
          winPercentDrop: 54,
          moverWinPercentBefore: 100,
          moverWinPercentAfter: 46,
          evalBefore: { type: 'mate', value: 2 },
          evalAfter: { type: 'cp', value: 50 },
        }),
      ),
    ).toBe('miss');

    expect(
      classifyMove(
        input({
          playedBest: false,
          winPercentDrop: 60,
          moverWinPercentBefore: 90,
          moverWinPercentAfter: 20,
          evalBefore: { type: 'cp', value: 600 },
          evalAfter: { type: 'cp', value: 200 },
        }),
      ),
    ).toBe('miss');

    expect(
      classifyMove(
        input({
          fenBefore: '4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1',
          playedUci: 'e4e5',
          bestMove: 'e4d5',
          playedBest: false,
          winPercentDrop: 30,
          moverWinPercentBefore: 85,
          moverWinPercentAfter: 50,
          evalBefore: { type: 'cp', value: 400 },
          evalAfter: { type: 'cp', value: 0 },
        }),
      ),
    ).toBe('miss');

    expect(
      classifyMove(
        input({
          playedBest: false,
          winPercentDrop: 100,
          moverWinPercentBefore: 100,
          moverWinPercentAfter: 0,
          evalBefore: { type: 'mate', value: 1 },
          evalAfter: { type: 'mate', value: 2 },
        }),
      ),
    ).toBe('blunder');
  });

  it('respects custom thresholds and misses below the miss threshold', () => {
    const thresholds = {
      ...DEFAULT_CLASSIFICATION_THRESHOLDS,
      excellent: 1,
      inaccuracy: 3,
      mistake: 6,
      miss: 9,
      blunder: 12,
    };
    expect(classifyMove(input({ playedBest: false, winPercentDrop: 2, thresholds }))).toBe('good');
    expect(classifyMove(input({ playedBest: false, winPercentDrop: 4, thresholds }))).toBe(
      'inaccuracy',
    );
    expect(
      classifyMove(
        input({
          playedBest: false,
          winPercentDrop: 10,
          moverWinPercentBefore: 85,
          moverWinPercentAfter: 50,
          evalBefore: { type: 'cp', value: 400 },
          evalAfter: { type: 'cp', value: 0 },
          thresholds: { ...thresholds, miss: 11 },
        }),
      ),
    ).toBe('mistake');
    expect(classificationFromDrop(0, false, thresholds)).toBe('excellent');
  });
});
