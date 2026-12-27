import { describe, expect, it } from 'vitest';
import { describeEvaluation, describeMoveIdeas } from './liveIdeas';
import { STARTING_FEN } from './liveParams';

function labels(fen: string, uci: string | null): string[] {
  return describeMoveIdeas(fen, uci).map((idea) => idea.label);
}

describe('describeMoveIdeas', () => {
  it('identifies checkmate and check', () => {
    expect(
      labels('rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq g3 0 2', 'd8h4'),
    ).toContain('Checkmate');
    expect(labels('1k6/8/8/8/8/8/8/R6K w - - 0 1', 'a1a8')).toContain('Check');
  });

  it('identifies captures, promotions, forks, sacrifices and attacks', () => {
    const capture = labels('rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 2', 'e4d5');
    expect(capture).toContain('Captures the pawn');

    const promotion = labels('8/P6k/8/8/8/8/8/7K w - - 0 1', 'a7a8q');
    expect(promotion).toContain('Promotes to a queen');

    const fork = labels('3q3k/5p2/8/4N3/8/8/8/7K w - - 0 1', 'e5f7');
    expect(fork).toEqual(
      expect.arrayContaining([
        'Check',
        'Captures the pawn',
        'Creates a fork',
        'Attacks the queen on d8',
      ]),
    );

    const attack = labels('7k/8/8/8/n7/8/8/R6K w - - 0 1', 'a1a3');
    expect(attack).toContain('Attacks the knight on a4');

    const sacrifice = labels('7k/8/8/3q4/8/8/8/R6K w - - 0 1', 'a1a3');
    expect(sacrifice).not.toContain('Sacrifices material');
    expect(labels('7k/8/8/8/q7/8/8/R6K w - - 0 1', 'a1a3')).toContain('Sacrifices material');
  });

  it('returns no ideas for quiet, malformed or missing moves', () => {
    expect(labels(STARTING_FEN, 'e2e4')).toEqual([]);
    expect(labels(STARTING_FEN, null)).toEqual([]);
    expect(labels(STARTING_FEN, 'bad')).toEqual([]);
    expect(labels('bad', 'e2e4')).toEqual([]);
    expect(labels(STARTING_FEN, 'e2e5')).toEqual([]);
  });
});

describe('describeEvaluation', () => {
  it('summarizes centipawn advantages from White perspective', () => {
    expect(describeEvaluation({ type: 'cp', value: 10 }, 'w')).toBe('Equal position');
    expect(describeEvaluation({ type: 'cp', value: 50 }, 'w')).toBe('White is slightly better');
    expect(describeEvaluation({ type: 'cp', value: 50 }, 'b')).toBe('Black is slightly better');
    expect(describeEvaluation({ type: 'cp', value: 150 }, 'w')).toBe('White is better');
    expect(describeEvaluation({ type: 'cp', value: 400 }, 'w')).toBe('White is winning');
    expect(describeEvaluation({ type: 'cp', value: -400 }, 'w')).toBe('Black is winning');
  });

  it('summarizes forced mates and checkmate terminal scores', () => {
    expect(describeEvaluation({ type: 'mate', value: 3 }, 'w')).toBe(
      'White has a forced mate in 3',
    );
    expect(describeEvaluation({ type: 'mate', value: 2 }, 'b')).toBe(
      'Black has a forced mate in 2',
    );
    expect(describeEvaluation({ type: 'mate', value: 0 }, 'w')).toBe('Black wins by checkmate');
    expect(describeEvaluation({ type: 'mate', value: 0 }, 'b')).toBe('White wins by checkmate');
  });
});
