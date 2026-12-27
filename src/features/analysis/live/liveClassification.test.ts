import { describe, expect, it } from 'vitest';
import type { EngineEvaluation } from '../types';
import { classifyLiveMove } from './liveClassification';
import { STARTING_FEN } from './liveParams';

const BEFORE: EngineEvaluation = {
  score: { type: 'cp', value: 100 },
  bestMove: 'e2e4',
  pv: ['e2e4'],
  depth: 12,
};

const AFTER_BEST: EngineEvaluation = {
  score: { type: 'cp', value: -40 },
  bestMove: 'e7e5',
  pv: ['e7e5'],
  depth: 12,
};

const AFTER_BLUNDER: EngineEvaluation = {
  score: { type: 'cp', value: 400 },
  bestMove: 'd7d5',
  pv: ['d7d5'],
  depth: 12,
};

const AFTER_EQUAL: EngineEvaluation = {
  score: { type: 'cp', value: 0 },
  bestMove: null,
  pv: [],
  depth: 12,
};

describe('classifyLiveMove', () => {
  it('returns null until both evaluations are available', () => {
    expect(
      classifyLiveMove({
        fenBefore: STARTING_FEN,
        fenAfter: STARTING_FEN,
        playedUci: 'e2e4',
        evalBefore: null,
        evalAfter: AFTER_BEST,
      }),
    ).toBeNull();
    expect(
      classifyLiveMove({
        fenBefore: STARTING_FEN,
        fenAfter: STARTING_FEN,
        playedUci: 'e2e4',
        evalBefore: BEFORE,
        evalAfter: null,
      }),
    ).toBeNull();
  });

  it('classifies the engine best move and book moves', () => {
    expect(
      classifyLiveMove({
        fenBefore: STARTING_FEN,
        fenAfter: STARTING_FEN,
        playedUci: 'e2e4',
        evalBefore: BEFORE,
        evalAfter: AFTER_BEST,
      }),
    ).toMatchObject({ classification: 'best', playedBest: true });
    expect(
      classifyLiveMove({
        fenBefore: STARTING_FEN,
        fenAfter: STARTING_FEN,
        playedUci: 'e2e4',
        evalBefore: BEFORE,
        evalAfter: AFTER_BEST,
      })?.winPercentDrop,
    ).toBeGreaterThan(0);

    expect(
      classifyLiveMove({
        fenBefore: STARTING_FEN,
        fenAfter: STARTING_FEN,
        playedUci: 'e2e4',
        evalBefore: BEFORE,
        evalAfter: AFTER_BEST,
        isBook: true,
      }),
    ).toMatchObject({ classification: 'book' });
  });

  it('classifies a large win-percentage drop as a blunder', () => {
    const result = classifyLiveMove({
      fenBefore: STARTING_FEN,
      fenAfter: STARTING_FEN,
      playedUci: 'a2a3',
      evalBefore: BEFORE,
      evalAfter: AFTER_BLUNDER,
    });
    expect(result).not.toBeNull();
    expect(result?.classification).toBe('blunder');
    expect(result?.playedBest).toBe(false);
    expect(result?.winPercentDrop).toBeGreaterThan(30);
    expect(result?.cpLoss).toBeGreaterThan(300);
  });

  it('respects custom thresholds', () => {
    const result = classifyLiveMove({
      fenBefore: STARTING_FEN,
      fenAfter: STARTING_FEN,
      playedUci: 'a2a3',
      evalBefore: BEFORE,
      evalAfter: AFTER_EQUAL,
      thresholds: { excellent: 1, inaccuracy: 5, mistake: 20, miss: 25, blunder: 30 },
    });
    expect(result?.classification).toBe('inaccuracy');
  });
});
