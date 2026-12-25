import { describe, expect, it } from 'vitest';
import { parseBestMove, parseInfoLine, parseUciMove } from './uci';

describe('parseInfoLine', () => {
  it('parses the fields we need from a full UCI info line', () => {
    expect(
      parseInfoLine(
        'info depth 12 seldepth 18 multipv 1 score cp 34 nodes 12345 nps 50000 hashfull 12 tbhits 0 time 250 pv e2e4 e7e5 g1f3',
      ),
    ).toEqual({
      depth: 12,
      seldepth: 18,
      multipv: 1,
      score: { type: 'cp', value: 34 },
      pv: ['e2e4', 'e7e5', 'g1f3'],
    });
  });

  it('parses mate scores, negative values and bound flags', () => {
    expect(parseInfoLine('info depth 10 score mate -3 pv e2e4 e7e5')).toEqual({
      depth: 10,
      score: { type: 'mate', value: -3 },
      pv: ['e2e4', 'e7e5'],
    });
    expect(parseInfoLine('info depth 5 score cp 12 lowerbound pv d2d4')).toEqual({
      depth: 5,
      score: { type: 'cp', value: 12 },
      pv: ['d2d4'],
    });
    expect(parseInfoLine('info depth 5 score cp 12 upperbound pv d2d4')).toEqual({
      depth: 5,
      score: { type: 'cp', value: 12 },
      pv: ['d2d4'],
    });
  });

  it('ignores engine strings and malformed lines', () => {
    expect(parseInfoLine('info string NNUE evaluation using nn-abc.nnue')).toBeNull();
    expect(parseInfoLine('bestmove e2e4')).toBeNull();
    expect(parseInfoLine('info')).toBeNull();
    expect(parseInfoLine('')).toBeNull();
    expect(parseInfoLine('info depth 3 score cp nope')).toEqual({ depth: 3 });
    expect(parseInfoLine('info depth 3 pv notamove e2e4')).toEqual({ depth: 3 });
    expect(parseInfoLine('info unknown 42')).toBeNull();
  });
});

describe('parseBestMove', () => {
  it('parses a best move with and without a ponder move', () => {
    expect(parseBestMove('bestmove e2e4 ponder e7e5')).toEqual({
      bestMove: 'e2e4',
      ponder: 'e7e5',
    });
    expect(parseBestMove('bestmove d2d4')).toEqual({ bestMove: 'd2d4', ponder: null });
    expect(parseBestMove('  bestmove e7e8q  ')).toEqual({ bestMove: 'e7e8q', ponder: null });
  });

  it('maps (none) to null and rejects malformed lines', () => {
    expect(parseBestMove('bestmove (none)')).toEqual({ bestMove: null, ponder: null });
    expect(parseBestMove('bestmove')).toBeNull();
    expect(parseBestMove('bestmove not-a-move')).toBeNull();
    expect(parseBestMove('info depth 4 score cp 0')).toBeNull();
  });
});

describe('parseUciMove', () => {
  it('parses normal moves and promotions', () => {
    expect(parseUciMove('e2e4')).toEqual({ from: 'e2', to: 'e4' });
    expect(parseUciMove('e7e8q')).toEqual({ from: 'e7', to: 'e8', promotion: 'q' });
    expect(parseUciMove('a1h8n')).toEqual({ from: 'a1', to: 'h8', promotion: 'n' });
  });

  it('rejects invalid coordinates and promotions', () => {
    expect(parseUciMove('')).toBeNull();
    expect(parseUciMove('e2')).toBeNull();
    expect(parseUciMove('e2e9')).toBeNull();
    expect(parseUciMove('i2e4')).toBeNull();
    expect(parseUciMove('e7e8x')).toBeNull();
    expect(parseUciMove('e7e8qq')).toBeNull();
    expect(parseUciMove('e2e4 e7e5')).toBeNull();
  });
});
