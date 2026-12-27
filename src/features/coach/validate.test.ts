import { describe, expect, it } from 'vitest';
import { validateGeneratedPuzzle } from './validate';
import type { GeneratedPuzzleDraft } from './types';
import type { PuzzleTheme } from '../puzzles/types';

const MATE_FEN = '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1';
const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

function draft(overrides: Partial<GeneratedPuzzleDraft> = {}): GeneratedPuzzleDraft {
  return {
    theme: 'missed_mate',
    fen: MATE_FEN,
    moveCount: 1,
    solution: ['a1a8'],
    title: 'Back rank mate',
    explanation: 'Ra8 is mate.',
    difficulty: 'easy',
    ...overrides,
  };
}

describe('validateGeneratedPuzzle', () => {
  it('accepts a legal mate-in-1 in UCI and SAN', () => {
    const uci = validateGeneratedPuzzle(draft(), { moveCount: 1, themes: ['missed_mate'] });
    expect(uci.ok).toBe(true);
    if (!uci.ok) return;
    expect(uci.value.bestMove).toBe('a1a8');
    expect(uci.value.bestMoveSan).toBe('Ra8#');
    expect(uci.value.sideToMove).toBe('w');
    expect(uci.value.moveNumber).toBe(1);
    expect(uci.value.normalizedFen).toBe('6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1');

    const san = validateGeneratedPuzzle(draft({ solution: ['Ra8#!'] }), {
      moveCount: 1,
      themes: ['missed_mate'],
    });
    expect(san.ok).toBe(true);
    if (san.ok) expect(san.value.uciLine).toEqual(['a1a8']);
  });

  it('accepts a legal five-move solution line', () => {
    const result = validateGeneratedPuzzle(
      draft({
        theme: 'positional',
        fen: START_FEN,
        moveCount: 5,
        solution: ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5', 'a7a6', 'b5c6', 'd7c6', 'e1g1'],
        title: 'Develop and castle',
      }),
      { moveCount: 5, themes: ['positional'] },
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.uciLine).toHaveLength(9);
      expect(result.value.sanLine[8]).toBe('O-O');
      expect(result.value.theme).toBe('positional');
    }
  });

  it.each([
    ['invalid FEN', draft({ fen: 'not a fen' }), 'invalid_fen'],
    ['illegal move', draft({ solution: ['a1b3'] }), 'illegal_solution'],
    ['wrong solution length', draft({ solution: ['a1a8', 'g8g7'] }), 'wrong_solution_length'],
    [
      'mate theme without mate',
      draft({ theme: 'missed_mate', fen: START_FEN, solution: ['e2e4'] }),
      'mate_required',
    ],
    [
      'pawn on first rank',
      draft({ fen: '4k3/8/8/8/8/8/8/4P1K1 w - - 0 1', solution: ['e1e2'] }),
      'invalid_fen',
    ],
    [
      'side not to move in check',
      draft({
        theme: 'positional',
        fen: '4k3/8/8/8/8/8/4R3/4K3 w - - 0 1',
        solution: ['e2e8'],
      }),
      'illegal_position',
    ],
    [
      'missing kings',
      draft({ fen: '8/8/8/8/8/8/8/4K3 w - - 0 1', solution: ['e1e2'] }),
      'invalid_fen',
    ],
  ])('rejects %s', (_label, candidate, reason) => {
    const result = validateGeneratedPuzzle(candidate, {
      moveCount: candidate.moveCount,
      themes: ['missed_mate'],
    });
    expect(result).toEqual({ ok: false, reason });
  });

  it('rejects when the draft move count differs from the request', () => {
    const result = validateGeneratedPuzzle(
      draft({ moveCount: 2, solution: ['a1a8', 'g8g7', 'a8a7'] }),
      { moveCount: 1, themes: ['missed_mate'] },
    );
    expect(result).toEqual({ ok: false, reason: 'wrong_move_count' });
  });

  it('handles invalid requested themes and unknown draft themes', () => {
    const result = validateGeneratedPuzzle(draft({ theme: 'unknown' as PuzzleTheme }), {
      moveCount: 1,
      themes: [],
    });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.theme).toBe('positional');

    const invalidOptions = validateGeneratedPuzzle(draft(), {
      moveCount: Number.NaN,
      themes: ['missed_mate'],
    });
    expect(invalidOptions).toEqual({ ok: false, reason: 'invalid_move_count' });
  });
});
