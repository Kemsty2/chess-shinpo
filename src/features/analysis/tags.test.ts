import { describe, expect, it } from 'vitest';
import type { MistakeTagContext } from './tags';
import { detectMistakeTags } from './tags';

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

function context(overrides: Partial<MistakeTagContext> = {}): MistakeTagContext {
  return {
    fenBefore: START_FEN,
    fenAfter: START_FEN,
    playedUci: 'e2e4',
    bestMove: null,
    replyBestMove: null,
    evalBefore: { type: 'cp', value: 0 },
    evalAfter: { type: 'cp', value: 0 },
    classification: 'mistake',
    ...overrides,
  };
}

describe('detectMistakeTags', () => {
  it('returns no tags for best and good moves', () => {
    const flagged = context({
      classification: 'best',
      evalBefore: { type: 'mate', value: 2 },
      evalAfter: { type: 'mate', value: 2 },
    });
    expect(detectMistakeTags(flagged)).toEqual([]);
    expect(detectMistakeTags({ ...flagged, classification: 'good' })).toEqual([]);
  });

  it('detects a missed forced mate', () => {
    expect(
      detectMistakeTags(
        context({
          evalBefore: { type: 'mate', value: 2 },
          evalAfter: { type: 'cp', value: 50 },
        }),
      ),
    ).toContain('missed_mate');
    expect(
      detectMistakeTags(
        context({
          evalBefore: { type: 'mate', value: 2 },
          evalAfter: { type: 'mate', value: -3 },
        }),
      ),
    ).not.toContain('missed_mate');
  });

  it('detects allowing a forced mate but not delivering checkmate', () => {
    expect(detectMistakeTags(context({ evalAfter: { type: 'mate', value: 2 } }))).toContain(
      'allowed_mate',
    );
    expect(detectMistakeTags(context({ evalAfter: { type: 'mate', value: 0 } }))).not.toContain(
      'allowed_mate',
    );
    expect(detectMistakeTags(context({ evalAfter: { type: 'mate', value: -2 } }))).not.toContain(
      'allowed_mate',
    );
  });

  it('detects a missed capture and ignores lines where the played move captures', () => {
    const missed = detectMistakeTags(
      context({
        fenBefore: '4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1',
        playedUci: 'e4e5',
        bestMove: 'e4d5',
      }),
    );
    expect(missed).toContain('missed_capture');

    const captured = detectMistakeTags(
      context({
        fenBefore: '4k3/8/8/3p1p2/4P3/8/8/4K3 w - - 0 1',
        playedUci: 'e4f5',
        bestMove: 'e4d5',
      }),
    );
    expect(captured).not.toContain('missed_capture');
  });

  it('detects en passant as a capture', () => {
    const missed = detectMistakeTags(
      context({
        fenBefore: '4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1',
        playedUci: 'e1e2',
        bestMove: 'e5d6',
      }),
    );
    expect(missed).toContain('missed_capture');
  });

  it('detects allowing a capture with the opponent best reply', () => {
    const tags = detectMistakeTags(
      context({
        fenAfter: '4k3/8/8/3p4/4P3/8/8/4K3 b - - 0 1',
        replyBestMove: 'd5e4',
      }),
    );
    expect(tags).toContain('allowed_capture');

    const quiet = detectMistakeTags(
      context({
        fenAfter: '4k3/8/8/3p4/4P3/8/8/4K3 b - - 0 1',
        replyBestMove: 'e8e7',
      }),
    );
    expect(quiet).not.toContain('allowed_capture');
  });

  it('detects a missed fork and ignores non-forking best moves', () => {
    const fork = detectMistakeTags(
      context({
        fenBefore: 'r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1',
        playedUci: 'e1e2',
        bestMove: 'b5c7',
      }),
    );
    expect(fork).toContain('missed_fork');

    const notFork = detectMistakeTags(
      context({
        playedUci: 'd2d4',
        bestMove: 'e2e4',
      }),
    );
    expect(notFork).not.toContain('missed_fork');

    const playedFork = detectMistakeTags(
      context({
        fenBefore: 'r3k1q1/8/8/3N4/8/8/8/4K3 w - - 0 1',
        playedUci: 'd5c7',
        bestMove: 'd5f6',
      }),
    );
    expect(playedFork).not.toContain('missed_fork');
  });

  it('combines multiple tactical tags', () => {
    const tags = detectMistakeTags(
      context({
        fenBefore: 'r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1',
        fenAfter: 'r3k3/8/8/3p4/4P3/8/8/4K3 b - - 0 1',
        playedUci: 'e1e2',
        bestMove: 'b5c7',
        replyBestMove: 'd5e4',
        evalBefore: { type: 'mate', value: 3 },
        evalAfter: { type: 'mate', value: 2 },
        classification: 'blunder',
      }),
    );
    expect(tags).toEqual(
      expect.arrayContaining(['missed_mate', 'allowed_mate', 'allowed_capture', 'missed_fork']),
    );
  });

  it('ignores malformed or illegal moves when checking captures and forks', () => {
    expect(
      detectMistakeTags(
        context({
          fenBefore: 'not a fen',
          playedUci: 'e2e4',
          bestMove: 'e2e4',
          classification: 'mistake',
        }),
      ),
    ).toEqual([]);
    expect(
      detectMistakeTags(
        context({
          playedUci: 'd2d4',
          bestMove: 'e2e5',
          classification: 'mistake',
        }),
      ),
    ).toEqual([]);
    expect(
      detectMistakeTags(
        context({
          playedUci: 'd2d4',
          bestMove: 'a8a7',
          classification: 'mistake',
        }),
      ),
    ).toEqual([]);
  });
});
