import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { BOOK_LINES, STANDARD_START_FEN, computeBookMoves, isBookSequence } from './openingBook';

describe('opening book', () => {
  it('contains only legal SAN lines from the standard start position', () => {
    expect(BOOK_LINES.length).toBeGreaterThan(30);
    for (const line of BOOK_LINES) {
      const chess = new Chess();
      for (const san of line) {
        expect(() => chess.move(san), `${line.join(' ')} at ${san}`).not.toThrow();
      }
    }
  });

  it('recognizes book prefixes in standard games only', () => {
    expect(isBookSequence(['e4'])).toBe(true);
    expect(isBookSequence(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4'])).toBe(true);
    expect(isBookSequence(['e4', 'e5', 'Qh5'])).toBe(false);
    expect(isBookSequence([])).toBe(false);

    expect(computeBookMoves(['e4', 'e5', 'Nf3', 'Nc6', 'Qh5'])).toEqual([
      true,
      true,
      true,
      true,
      false,
    ]);
    expect(
      computeBookMoves(['e4', 'e5'], 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 2'),
    ).toEqual([false, false]);
    expect(computeBookMoves([], STANDARD_START_FEN)).toEqual([]);
  });
});
