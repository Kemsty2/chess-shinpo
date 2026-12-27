import { describe, expect, it } from 'vitest';
import {
  capturedValue,
  createsFork,
  deliversCheckmate,
  givesCheck,
  isCapture,
  isPromotionMove,
  isSacrifice,
  materialGain,
} from './tactics';

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

describe('tactics helpers', () => {
  it('detects captures including en passant', () => {
    expect(capturedValue(START_FEN, 'e2e4')).toBe(0);
    expect(isCapture(START_FEN, 'e2e4')).toBe(false);
    expect(capturedValue('4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1', 'e4d5')).toBe(1);
    expect(isCapture('4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1', 'e4d5')).toBe(true);
    expect(capturedValue('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1', 'e5d6')).toBe(1);
    expect(capturedValue('not a fen', 'e2e4')).toBe(0);
    expect(capturedValue(START_FEN, 'bad')).toBe(0);
    expect(capturedValue('4k3/8/8/8/8/8/8/4K3 w - - 0 1', 'e2e4')).toBe(0);
  });

  it('detects forks, checks and checkmates', () => {
    expect(createsFork('r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1', 'b5c7')).toBe(true);
    expect(createsFork(START_FEN, 'e2e4')).toBe(false);
    expect(createsFork(START_FEN, 'bad')).toBe(false);
    expect(createsFork('not a fen', 'e2e4')).toBe(false);
    expect(createsFork('4k3/8/8/8/8/8/8/4K3 w - - 0 1', 'e1e2')).toBe(false);

    const mateFen = '6k1/5ppp/8/8/8/8/8/R3K3 w Q - 0 1';
    expect(deliversCheckmate(mateFen, 'a1a8')).toBe(true);
    expect(givesCheck(mateFen, 'a1a8')).toBe(true);
    expect(deliversCheckmate(START_FEN, 'e2e4')).toBe(false);
    expect(givesCheck(START_FEN, 'bad')).toBe(false);
    expect(deliversCheckmate('not a fen', 'a1a8')).toBe(false);
  });

  it('identifies promotions and sacrifices', () => {
    expect(isPromotionMove('a7a8q')).toBe(true);
    expect(isPromotionMove('e2e4')).toBe(false);
    expect(isPromotionMove('bad')).toBe(false);

    const sacFen = '4k3/8/7p/8/8/5N2/8/4K3 w - - 0 1';
    expect(isSacrifice(sacFen, 'f3g5')).toBe(true);
    expect(isSacrifice(START_FEN, 'e2e4')).toBe(false);
    expect(isSacrifice(sacFen, 'bad')).toBe(false);
    expect(isSacrifice('not a fen', 'f3g5')).toBe(false);
    expect(isSacrifice('4k3/8/8/8/8/8/8/4K3 w - - 0 1', 'e1e2')).toBe(false);
  });

  it('measures immediate material gain', () => {
    expect(materialGain('4k3/8/8/8/8/1r6/8/2N1K3 w - - 0 1', 'c1b3')).toBe(2);
    expect(materialGain(START_FEN, 'e2e4')).toBe(0);
    expect(materialGain(START_FEN, 'bad')).toBe(0);
    expect(materialGain('not a fen', 'e2e4')).toBe(0);
    expect(materialGain('4k3/8/8/8/8/8/8/4K3 w - - 0 1', 'e1e2')).toBe(0);
  });
});
