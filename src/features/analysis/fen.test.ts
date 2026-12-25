import { describe, expect, it } from 'vitest';
import { getTerminalEvaluation, normalizeFen, positionCacheKey, uciToSan } from './fen';

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const FOOLS_MATE_FEN = 'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3';
const STALEMATE_FEN = '7k/5Q2/6K1/8/8/8/8/8 b - - 0 1';
const BARE_KINGS_FEN = '7k/8/6K1/8/8/8/8/8 w - - 0 1';

describe('normalizeFen', () => {
  it('keeps position fields and resets move counters', () => {
    expect(normalizeFen(`${START_FEN.split(' ').slice(0, 4).join(' ')} 5 9`)).toBe(START_FEN);
    expect(normalizeFen(`  ${START_FEN}  `)).toBe(START_FEN);
  });

  it('rejects malformed and unsafe FENs', () => {
    expect(normalizeFen('')).toBeNull();
    expect(normalizeFen('not a fen')).toBeNull();
    expect(normalizeFen(`${START_FEN}\nbestmove e2e4`)).toBeNull();
    expect(normalizeFen(START_FEN.replace(' w ', ' x '))).toBeNull();
    expect(normalizeFen(START_FEN.replace('KQkq', 'abc'))).toBeNull();
    expect(normalizeFen(START_FEN.replace(' - ', ' z9 '))).toBeNull();
    expect(normalizeFen(START_FEN.replace(/ 0 1$/, ' x 1'))).toBeNull();
    expect(normalizeFen(START_FEN.replace(/^rnbqkbnr/, 'rnbqkbnrX'))).toBeNull();
    expect(normalizeFen('8/8/8/8/8/8/8/8 w - - 0 1')).toBeNull();
    expect(normalizeFen(`${START_FEN.split(' ')[0]}/8 w - - 0 1`)).toBeNull();
    expect(normalizeFen('4k3/8/8/8/8/8/8/4K3 w - e3 0 1')).toBeNull();
  });
});

describe('positionCacheKey', () => {
  it('combines the normalized position and depth', () => {
    expect(positionCacheKey(START_FEN, 12)).toBe(`${START_FEN}|12`);
    expect(positionCacheKey(START_FEN, 18)).toBe(`${START_FEN}|18`);
    expect(positionCacheKey('bad', 12)).toBeNull();
  });
});

describe('getTerminalEvaluation', () => {
  it('returns a losing mate score for checkmate', () => {
    expect(getTerminalEvaluation(FOOLS_MATE_FEN)).toEqual({
      score: { type: 'mate', value: 0 },
      bestMove: null,
      pv: [],
      depth: 0,
    });
  });

  it('returns a drawn score for stalemate, insufficient material and fifty-move draws', () => {
    for (const fen of [STALEMATE_FEN, BARE_KINGS_FEN, '4k3/8/8/8/8/8/8/R3K3 w - - 100 60']) {
      expect(getTerminalEvaluation(fen)).toEqual({
        score: { type: 'cp', value: 0 },
        bestMove: null,
        pv: [],
        depth: 0,
      });
    }
  });

  it('returns null for playable positions and unparseable FENs', () => {
    expect(getTerminalEvaluation(START_FEN)).toBeNull();
    expect(getTerminalEvaluation('not a fen')).toBeNull();
  });
});

describe('uciToSan', () => {
  it('converts normal, castling and promotion moves to SAN', () => {
    expect(uciToSan(START_FEN, 'e2e4')).toBe('e4');
    expect(uciToSan('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1', 'e1g1')).toBe('O-O');
    expect(uciToSan('8/4P3/8/8/8/8/8/4K2k w - - 0 1', 'e7e8q')).toBe('e8=Q');
  });

  it('returns null for missing, malformed or illegal moves', () => {
    expect(uciToSan(START_FEN, null)).toBeNull();
    expect(uciToSan(START_FEN, 'bad')).toBeNull();
    expect(uciToSan(START_FEN, 'e2e5')).toBeNull();
    expect(uciToSan('not a fen', 'e2e4')).toBeNull();
  });
});
