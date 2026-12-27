import { describe, expect, it } from 'vitest';
import { buildAnalysisHref, parseLiveAnalysisQuery, STARTING_FEN } from './liveParams';

describe('live analysis route params', () => {
  it('builds a shareable analysis URL with position and source context', () => {
    const href = buildAnalysisHref({
      fen: '8/8/8/8/8/8/8/K6k w - - 0 1',
      orientation: 'black',
      from: 'game',
      gameId: 'game/42',
    });
    const params = new URLSearchParams(href.split('?')[1]);
    expect(href.startsWith('/analysis?')).toBe(true);
    expect(params.get('fen')).toBe('8/8/8/8/8/8/8/K6k w - - 0 1');
    expect(params.get('orientation')).toBe('black');
    expect(params.get('from')).toBe('game');
    expect(params.get('gameId')).toBe('game/42');
  });

  it('uses the starting position and home link when no query is given', () => {
    expect(parseLiveAnalysisQuery(new URLSearchParams())).toEqual({
      initialFen: STARTING_FEN,
      fenWasInvalid: false,
      initialLabel: 'Starting position',
      orientation: 'white',
      backHref: '/',
      backLabel: 'Back to home',
    });
  });

  it('restores a valid FEN, orientation and game back link', () => {
    const fen = '8/8/8/8/8/8/8/K6k b - - 0 1';
    const location = parseLiveAnalysisQuery(
      new URLSearchParams({
        fen,
        orientation: 'black',
        from: 'game',
        gameId: 'a b/c',
      }),
    );
    expect(location).toEqual({
      initialFen: fen,
      fenWasInvalid: false,
      initialLabel: 'Position from game',
      orientation: 'black',
      backHref: '/games/a%20b%2Fc',
      backLabel: 'Back to game',
    });
  });

  it('supports puzzle links and alternate orientation parameter names', () => {
    expect(
      parseLiveAnalysisQuery(new URLSearchParams({ from: 'puzzle', orient: 'black' })),
    ).toMatchObject({
      initialFen: STARTING_FEN,
      fenWasInvalid: false,
      initialLabel: 'Starting position',
      orientation: 'black',
      backHref: '/puzzles/play',
      backLabel: 'Back to puzzles',
    });
    expect(
      parseLiveAnalysisQuery(
        new URLSearchParams({ fen: '8/8/8/8/8/8/8/K6k w - - 0 1', from: 'puzzle' }),
      ).initialLabel,
    ).toBe('Position from puzzle');
    expect(
      parseLiveAnalysisQuery(new URLSearchParams({ fen: '8/8/8/8/8/8/8/K6k w - - 0 1' }))
        .initialLabel,
    ).toBe('Custom position');
    expect(parseLiveAnalysisQuery(new URLSearchParams({ side: 'black' })).orientation).toBe(
      'black',
    );
  });

  it('falls back to the starting position for invalid FENs and missing game ids', () => {
    expect(
      parseLiveAnalysisQuery(
        new URLSearchParams({ fen: 'not-a-fen', orientation: 'sideways', from: 'game' }),
      ),
    ).toEqual({
      initialFen: STARTING_FEN,
      fenWasInvalid: true,
      initialLabel: 'Starting position',
      orientation: 'white',
      backHref: '/',
      backLabel: 'Back to home',
    });
  });
});
