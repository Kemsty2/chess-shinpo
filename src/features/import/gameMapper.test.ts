import { describe, expect, it } from 'vitest';
import {
  GAME_DRAW,
  GAME_LOSS,
  GAME_WIN,
  ITALIAN_PGN,
  USERNAME,
  makeRecord,
} from '../../test/fixtures/chesscom';
import {
  detectUserColor,
  mapChesscomGame,
  mapChesscomGames,
  normalizeTimeClass,
} from './gameMapper';

describe('normalizeTimeClass', () => {
  it('keeps known classes and maps anything else to unknown', () => {
    expect(normalizeTimeClass('bullet')).toBe('bullet');
    expect(normalizeTimeClass('blitz')).toBe('blitz');
    expect(normalizeTimeClass('rapid')).toBe('rapid');
    expect(normalizeTimeClass('daily')).toBe('daily');
    expect(normalizeTimeClass('correspondence')).toBe('unknown');
    expect(normalizeTimeClass(undefined)).toBe('unknown');
  });
});

describe('detectUserColor', () => {
  it('matches usernames case-insensitively', () => {
    expect(detectUserColor(GAME_LOSS, 'AlexMorgan')).toBe('white');
    expect(detectUserColor(GAME_DRAW, 'ALEXMORGAN')).toBe('black');
    expect(detectUserColor(GAME_LOSS, 'someoneelse')).toBeNull();
  });
});

describe('mapChesscomGame', () => {
  it('maps a loss with full metadata', () => {
    const game = mapChesscomGame(GAME_LOSS, 'AlexMorgan', 5000);
    expect(game).toMatchObject({
      id: 'game-loss-1',
      url: 'https://www.chess.com/game/live/1001',
      username: USERNAME,
      userColor: 'white',
      result: '0-1',
      userOutcome: 'loss',
      timeClass: 'blitz',
      timeControl: '600',
      rated: true,
      endTime: 1767225600,
      opening: 'Italian Game Giuoco Piano',
      eco: 'C50',
      pgn: ITALIAN_PGN,
      importedAt: 5000,
      analysisStatus: 'pending',
    });
    expect(game?.white).toEqual({ username: 'alexmorgan', rating: 1200, result: 'resigned' });
    expect(game?.black).toEqual({ username: 'danielk', rating: 1320, result: 'win' });
  });

  it('maps wins and draws from either color', () => {
    const win = mapChesscomGame(GAME_WIN, USERNAME);
    expect(win).toMatchObject({
      userColor: 'white',
      result: '1-0',
      userOutcome: 'win',
      timeClass: 'rapid',
      opening: 'Kings Pawn Opening',
      eco: 'C20',
    });

    const draw = mapChesscomGame(GAME_DRAW, USERNAME);
    expect(draw).toMatchObject({
      userColor: 'black',
      result: '1/2-1/2',
      userOutcome: 'draw',
      timeClass: 'bullet',
      opening: 'Reti Opening',
    });
  });

  it('maps a black win for the user', () => {
    const record = makeRecord({
      uuid: 'black-win',
      white: { username: 'opponent', rating: 1100, result: 'timeout' },
      black: { username: 'alexmorgan', rating: 1200, result: 'win' },
    });
    expect(mapChesscomGame(record, USERNAME)?.userOutcome).toBe('win');
  });

  it("skips games that are not the user's, variants, custom setups and missing data", () => {
    const withoutUser = makeRecord({
      white: { username: 'a', result: 'win' },
      black: { username: 'b', result: 'resigned' },
    });
    expect(mapChesscomGame(withoutUser, USERNAME)).toBeNull();
    expect(mapChesscomGame(makeRecord({ rules: 'chess960' }), USERNAME)).toBeNull();
    expect(mapChesscomGame(makeRecord({ initial_setup: true }), USERNAME)).toBeNull();
    expect(mapChesscomGame(makeRecord({ pgn: '   ' }), USERNAME)).toBeNull();
    expect(mapChesscomGame(makeRecord({ white: undefined }), USERNAME)).toBeNull();
    expect(
      mapChesscomGame(makeRecord({ black: { rating: 1200, result: 'win' } }), USERNAME),
    ).toBeNull();
    expect(mapChesscomGame(makeRecord({ uuid: '', url: '' }), USERNAME)).toBeNull();
  });

  it('falls back to the game URL as id when uuid is missing', () => {
    const game = mapChesscomGame(makeRecord({ uuid: undefined }), USERNAME);
    expect(game?.id).toBe('https://www.chess.com/game/live/1001');
  });

  it('tolerates optional fields and malformed values', () => {
    const pgnOnly = '[Event "Casual"]\n\n1. e4 e5 1-0';
    const game = mapChesscomGame(
      {
        url: 'https://www.chess.com/game/live/9',
        pgn: pgnOnly,
        white: { username: 'alexmorgan' },
        black: { username: 'opponent', rating: Number.NaN, result: '' },
        time_class: 'weird',
        rules: undefined,
        eco: 'not a url',
        end_time: Number.NaN,
        rated: false,
        time_control: undefined,
      },
      USERNAME,
    );
    expect(game).toMatchObject({
      id: 'https://www.chess.com/game/live/9',
      result: '1/2-1/2',
      userOutcome: 'draw',
      timeClass: 'unknown',
      timeControl: '',
      rated: false,
      endTime: 0,
      opening: null,
      eco: null,
    });
    expect(game?.white.rating).toBeNull();
    expect(game?.black.rating).toBeNull();
  });

  it('derives the opening from PGN headers when the API eco URL is absent', () => {
    const fromEcoUrlHeader = mapChesscomGame(makeRecord({ eco: undefined }), USERNAME);
    expect(fromEcoUrlHeader?.opening).toBe('Italian Game Giuoco Piano');

    const fromOpeningHeader = mapChesscomGame(
      makeRecord({ eco: undefined, pgn: '[Opening "Sicilian Defense"]\n\n1. e4 c5 1-0' }),
      USERNAME,
    );
    expect(fromOpeningHeader?.opening).toBe('Sicilian Defense');

    const untrusted = mapChesscomGame(
      makeRecord({
        eco: 'https://evilchess.com/openings/Fake-Opening',
        pgn: '[Event "x"]\n\n1. e4 e5 1-0',
      }),
      USERNAME,
    );
    expect(untrusted?.opening).toBeNull();

    const emptyOpening = mapChesscomGame(
      makeRecord({
        eco: 'https://www.chess.com/openings/---',
        pgn: '[Event "x"]\n\n1. e4 e5 1-0',
      }),
      USERNAME,
    );
    expect(emptyOpening?.opening).toBeNull();

    const noPath = mapChesscomGame(
      makeRecord({ eco: 'https://www.chess.com/', pgn: '[Event "x"]\n\n1. e4 e5 1-0' }),
      USERNAME,
    );
    expect(noPath?.opening).toBeNull();

    const blankOpeningHeader = mapChesscomGame(
      makeRecord({ eco: undefined, pgn: '[Opening "   "]\n\n1. e4 e5 1-0' }),
      USERNAME,
    );
    expect(blankOpeningHeader?.opening).toBeNull();

    const blankEcoHeader = mapChesscomGame(
      makeRecord({ pgn: '[ECO "  "]\n\n1. e4 e5 1-0' }),
      USERNAME,
    );
    expect(blankEcoHeader?.eco).toBeNull();
  });

  it('handles a nullish record defensively', () => {
    expect(mapChesscomGame(null as never, USERNAME)).toBeNull();
  });
});

describe('mapChesscomGames', () => {
  it('maps valid records and counts skipped entries', () => {
    const { games, skipped } = mapChesscomGames(
      [GAME_LOSS, GAME_WIN, null, 'not a game', makeRecord({ rules: 'chess960' })],
      USERNAME,
      1234,
    );
    expect(games.map((game) => game.id)).toEqual(['game-loss-1', 'game-win-2']);
    expect(games.every((game) => game.importedAt === 1234)).toBe(true);
    expect(skipped).toBe(3);
  });
});
