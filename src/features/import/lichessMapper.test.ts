import { describe, expect, it } from 'vitest';
import {
  LICHESS_ABORTED,
  LICHESS_CLASSICAL,
  LICHESS_DRAW,
  LICHESS_LOSS,
  LICHESS_NO_PGN,
  LICHESS_OPPONENT_ONLY,
  LICHESS_SKIPPED_RECORDS,
  LICHESS_USER,
  LICHESS_VARIANT,
  LICHESS_WIN,
} from '../../test/fixtures/lichess';
import { mapLichessGame, mapLichessGames } from './lichessMapper';

describe('mapLichessGame', () => {
  it('maps a standard win with ratings, opening, clock and source metadata', () => {
    const game = mapLichessGame(LICHESS_WIN, LICHESS_USER, 1234);

    expect(game).toMatchObject({
      id: 'lichess:abc12345',
      source: 'lichess',
      url: 'https://lichess.org/abc12345',
      username: 'thibault',
      userColor: 'white',
      white: { username: 'Thibault', rating: 1830, result: 'win' },
      black: { username: 'mohamed', rating: 1738, result: 'loss' },
      result: '1-0',
      userOutcome: 'win',
      timeClass: 'blitz',
      timeControl: '300+3',
      rated: true,
      endTime: 1767225600,
      opening: 'Sicilian Defense: Bowdler Attack',
      eco: 'B20',
      importedAt: 1234,
      analysisStatus: 'pending',
    });
    expect(game?.pgn).toContain('[GameId "abc12345"]');
  });

  it('maps black-side wins, draws and classical/correspondence speeds', () => {
    const loss = mapLichessGame(LICHESS_LOSS, LICHESS_USER, 1);
    expect(loss).toMatchObject({
      userColor: 'black',
      result: '1-0',
      userOutcome: 'loss',
      timeClass: 'rapid',
      timeControl: '600',
      white: { result: 'win' },
      black: { result: 'loss' },
    });

    const draw = mapLichessGame(LICHESS_DRAW, LICHESS_USER, 1);
    expect(draw).toMatchObject({
      userColor: 'black',
      result: '1/2-1/2',
      userOutcome: 'draw',
      timeClass: 'daily',
      rated: false,
      opening: null,
      eco: null,
    });

    expect(mapLichessGame(LICHESS_CLASSICAL, LICHESS_USER, 1)?.timeClass).toBe('rapid');
  });

  it('falls back to PGN headers when opening, clock or result fields are missing', () => {
    const game = mapLichessGame(
      {
        ...LICHESS_WIN,
        opening: undefined,
        clock: undefined,
        winner: undefined,
        status: undefined,
      },
      LICHESS_USER,
      1,
    );
    expect(game).toMatchObject({
      opening: 'Sicilian Defense: Bowdler Attack',
      eco: 'B20',
      timeControl: '300+3',
      result: '1-0',
    });
  });

  it('skips non-standard variants, other players, missing PGNs and aborted games', () => {
    expect(mapLichessGame(LICHESS_VARIANT, LICHESS_USER, 1)).toBeNull();
    expect(mapLichessGame(LICHESS_OPPONENT_ONLY, LICHESS_USER, 1)).toBeNull();
    expect(mapLichessGame(LICHESS_NO_PGN, LICHESS_USER, 1)).toBeNull();
    expect(mapLichessGame(LICHESS_ABORTED, LICHESS_USER, 1)).toBeNull();
    expect(mapLichessGame(null as never, LICHESS_USER, 1)).toBeNull();
  });

  it('handles missing ids and result headers safely', () => {
    expect(mapLichessGame({ ...LICHESS_WIN, id: '' }, LICHESS_USER, 1)).toBeNull();
    const noResult = mapLichessGame(
      {
        ...LICHESS_WIN,
        winner: undefined,
        status: 'unknownFinish',
        pgn: (LICHESS_WIN.pgn ?? '')
          .replace('[Result "1-0"]', '[Result "*"]')
          .replace(' 1-0', ' *'),
      },
      LICHESS_USER,
      1,
    );
    expect(noResult).toBeNull();
  });

  it('counts skipped records when mapping a batch', () => {
    const mapped = mapLichessGames(
      [LICHESS_WIN, LICHESS_LOSS, ...LICHESS_SKIPPED_RECORDS, null],
      LICHESS_USER,
      10,
    );
    expect(mapped.games.map((game) => game.id)).toEqual(['lichess:abc12345', 'lichess:def67890']);
    expect(mapped.skipped).toBe(5);
    expect(mapped.games.every((game) => game.importedAt === 10)).toBe(true);
  });
});
