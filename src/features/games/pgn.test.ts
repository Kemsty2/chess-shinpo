import { describe, expect, it } from 'vitest';
import { ITALIAN_PGN } from '../../test/fixtures/chesscom';
import { PgnParseError, formatPlyLabel, getFenAtPly, parsePgn } from './pgn';

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

describe('parsePgn', () => {
  it('parses moves with before/after FENs and move numbers', () => {
    const parsed = parsePgn(ITALIAN_PGN);
    expect(parsed.startFen).toBe(START_FEN);
    expect(parsed.moves).toHaveLength(22);
    expect(parsed.moves[0]).toMatchObject({
      ply: 1,
      moveNumber: 1,
      color: 'w',
      san: 'e4',
      from: 'e2',
      to: 'e4',
      uci: 'e2e4',
      fenBefore: START_FEN,
    });
    expect(parsed.moves[0]?.fenAfter).toContain('4P3');
    expect(parsed.moves[8]).toMatchObject({
      ply: 9,
      moveNumber: 5,
      color: 'w',
      san: 'Bxf7+',
      from: 'c4',
      to: 'f7',
      uci: 'c4f7',
    });
    expect(parsed.moves[1]).toMatchObject({ ply: 2, moveNumber: 1, color: 'b', san: 'e5' });
    expect(parsed.moves[21]).toMatchObject({
      ply: 22,
      moveNumber: 11,
      color: 'b',
      san: 'Qd6',
    });
    expect(parsed.finalFen).toBe(parsed.moves[21]?.fenAfter);
  });

  it('parses short games and PGN comments', () => {
    const parsed = parsePgn(
      '[Event "Test"]\n\n1. e4 {best by test} e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0',
    );
    expect(parsed.moves).toHaveLength(7);
    expect(parsed.moves[6]?.san).toBe('Qxf7#');
    expect(parsed.moves[6]?.fenAfter).toContain('Q');
  });

  it('parses a PGN with no moves', () => {
    const parsed = parsePgn('[Result "*"]\n\n*');
    expect(parsed.moves).toEqual([]);
    expect(parsed.startFen).toBe(START_FEN);
    expect(parsed.finalFen).toBe(START_FEN);
  });

  it('throws PgnParseError for empty or invalid PGNs', () => {
    expect(() => parsePgn('   ')).toThrow(PgnParseError);
    expect(() => parsePgn('1. e4 e5 2. Ke3')).toThrow(PgnParseError);
    expect(() => parsePgn('1. e4 e5 2. Ke3')).toThrow(/Invalid move/);
  });
});

describe('formatPlyLabel', () => {
  it('formats white and black moves', () => {
    const parsed = parsePgn(ITALIAN_PGN);
    expect(formatPlyLabel(parsed.moves[0]!)).toBe('1. e4');
    expect(formatPlyLabel(parsed.moves[1]!)).toBe('1... e5');
    expect(formatPlyLabel(parsed.moves[8]!)).toBe('5. Bxf7+');
  });
});

describe('getFenAtPly', () => {
  it('returns the start, intermediate and clamped final positions', () => {
    const parsed = parsePgn(ITALIAN_PGN);
    expect(getFenAtPly(parsed, 0)).toBe(START_FEN);
    expect(getFenAtPly(parsed, -5)).toBe(START_FEN);
    expect(getFenAtPly(parsed, 1)).toBe(parsed.moves[0]?.fenAfter);
    expect(getFenAtPly(parsed, 999)).toBe(parsed.finalFen);
    expect(getFenAtPly(parsePgn('[Result "*"]\n\n*'), 3)).toBe(START_FEN);
  });
});
