import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ChessShinpoDB } from '../../db/database';
import { getLibraryGameCount, listLibraryGames } from '../../db/repositories';
import { formatGameDate } from '../games/format';
import { DRAW_PGN, ITALIAN_PGN, SCHOLARS_PGN } from '../../test/fixtures/chesscom';
import {
  importPgnFile,
  importPgnGames,
  mapPgnGames,
  MAX_PGN_BYTES,
  MAX_PGN_GAMES,
  PgnImportError,
  splitPgnGames,
} from './pgnImport';

const ENCROISSANT_PGN = `[Event "rated blitz game"]
[Site "En Croissant"]
[Date "2026.12.20"]
[UTCDate "2026.12.20"]
[UTCTime "18:30:00"]
[Round "-"]
[White "alexmorgan"]
[Black "opponent"]
[Result "1-0"]
[WhiteElo "1500"]
[BlackElo "1600"]
[TimeControl "300+2"]
[ECO "C50"]
[Opening "Italian Game"]
[Termination "Normal"]

1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 1-0`;

const MINIMAL_PGN = `[Event "casual bullet game"]
[White "someone"]
[Black "other"]
[Result "0-1"]
[TimeControl "60+0"]

1. e4 e5 0-1`;

function withHeaders(overrides: Record<string, string>, base = MINIMAL_PGN): string {
  let result = base;
  for (const [key, value] of Object.entries(overrides)) {
    const line = `[${key} "${value}"]`;
    if (new RegExp(`^\\[${key} `, 'm').test(result)) {
      result = result.replace(new RegExp(`^\\[${key} "[^"]*"\\]`, 'm'), line);
    } else {
      result = `${line}\n${result}`;
    }
  }
  return result;
}

let db: ChessShinpoDB;

beforeEach(() => {
  db = new ChessShinpoDB(`chess-shinpo-pgn-${Math.random().toString(36).slice(2)}`);
});

afterEach(async () => {
  await db.delete();
});

describe('splitPgnGames', () => {
  it('splits multi-game PGNs separated by blank lines or directly', () => {
    expect(splitPgnGames('   \n  ')).toEqual([]);
    expect(splitPgnGames(`${SCHOLARS_PGN}\n\n${DRAW_PGN}`)).toHaveLength(2);
    const joined = `${SCHOLARS_PGN}\n${ITALIAN_PGN}`;
    expect(splitPgnGames(joined)).toHaveLength(2);
    expect(splitPgnGames(joined)[0]).toContain('[White "alexmorgan"]');
    expect(splitPgnGames(joined)[1]).toContain('[Black "danielk"]');
  });

  it('normalizes CRLF and strips a BOM', () => {
    const games = splitPgnGames(`\uFEFF${SCHOLARS_PGN.replace(/\n/g, '\r\n')}`);
    expect(games).toHaveLength(1);
    expect(games[0]).not.toContain('\r');
  });
});

describe('mapPgnGames', () => {
  it('maps headers, ratings, opening, date and time control from an En Croissant export', () => {
    const { games, skipped } = mapPgnGames(ENCROISSANT_PGN, {
      username: ' AlexMorgan ',
      importedAt: 999,
    });
    expect(skipped).toBe(0);
    expect(games).toHaveLength(1);
    const game = games[0]!;
    expect(game).toMatchObject({
      source: 'pgn',
      url: '',
      username: 'alexmorgan',
      userColor: 'white',
      white: { username: 'alexmorgan', rating: 1500, result: 'win' },
      black: { username: 'opponent', rating: 1600, result: 'loss' },
      result: '1-0',
      userOutcome: 'win',
      timeClass: 'blitz',
      timeControl: '300+2',
      rated: true,
      endTime: Math.floor(Date.parse('2026-12-20T18:30:00Z') / 1000),
      opening: 'Italian Game',
      eco: 'C50',
      importedAt: 999,
      analysisStatus: 'pending',
    });
    expect(game.id).toMatch(/^pgn:[0-9a-f]{16}$/);
  });

  it('keeps date-only PGN dates on their calendar day in negative UTC offsets', () => {
    const originalTimezone = process.env.TZ;
    process.env.TZ = 'America/Los_Angeles';
    try {
      const dateHeaders: Array<Record<string, string>> = [
        { Date: '2026.12.20' },
        { Date: '2026.12.20', UTCDate: '2026.12.20' },
      ];
      for (const headers of dateHeaders) {
        const { games } = mapPgnGames(withHeaders(headers), { importedAt: 999 });
        expect(games).toHaveLength(1);
        expect(formatGameDate(games[0]?.endTime ?? 0)).toBe('Dec 20, 2026');
      }
    } finally {
      if (originalTimezone === undefined) {
        delete process.env.TZ;
      } else {
        process.env.TZ = originalTimezone;
      }
    }
  });

  it('detects the user from either color or uses the fallback side and username placeholder', () => {
    const asBlack = mapPgnGames(withHeaders({ Black: 'alexmorgan', White: 'opponent' }), {
      username: 'alexmorgan',
    });
    expect(asBlack.games[0]?.userColor).toBe('black');
    expect(asBlack.games[0]?.userOutcome).toBe('win');

    const fallback = mapPgnGames(DRAW_PGN, { fallbackColor: 'black' });
    expect(fallback.games[0]).toMatchObject({
      username: 'pgn',
      userColor: 'black',
      userOutcome: 'draw',
    });

    const defaultSide = mapPgnGames(SCHOLARS_PGN);
    expect(defaultSide.games[0]?.userColor).toBe('white');
  });

  it.each([
    ['60+0', 'bullet'],
    ['300+3', 'blitz'],
    ['600+0', 'rapid'],
    ['1800+0', 'rapid'],
    ['300/1', 'daily'],
    ['', 'unknown'],
  ])('infers time class from TimeControl %s -> %s', (timeControl, expected) => {
    const pgn = withHeaders(
      timeControl === '' ? { TimeControl: '', Event: '' } : { TimeControl: timeControl },
    );
    expect(mapPgnGames(pgn).games[0]?.timeClass).toBe(expected);
  });

  it('falls back to the Event header for time class', () => {
    const pgn = withHeaders({ Event: 'rated classical game', TimeControl: '' });
    expect(mapPgnGames(pgn).games[0]?.timeClass).toBe('rapid');
  });

  it('skips malformed, incomplete, variant and illegal games', () => {
    const illegal = `[Event "bad"]
[White "a"]
[Black "b"]
[Result "1-0"]

1. e4 e5 2. Ke3 1-0`;
    const { games, skipped } = mapPgnGames(
      [
        illegal,
        withHeaders({ Result: '*' }, MINIMAL_PGN.replace('0-1', '*')),
        withHeaders({ Variant: 'Chess960' }),
        withHeaders({
          SetUp: '1',
          FEN: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
        }),
        withHeaders({ White: '' }),
        MINIMAL_PGN,
      ].join('\n\n'),
    );
    expect(games).toHaveLength(1);
    expect(games[0]?.userColor).toBe('white');
    expect(skipped).toBe(5);
  });

  it('keeps only safe chess-site URLs', () => {
    const lichess = mapPgnGames(withHeaders({ Site: 'https://lichess.org/abc12345' }));
    expect(lichess.games[0]?.url).toBe('https://lichess.org/abc12345');
    const chesscom = mapPgnGames(withHeaders({ Site: 'https://www.chess.com/game/live/1' }));
    expect(chesscom.games[0]?.url).toBe('https://www.chess.com/game/live/1');
    for (const site of ['javascript:alert(1)', 'https://evil.example/game', 'En Croissant']) {
      expect(mapPgnGames(withHeaders({ Site: site })).games[0]?.url).toBe('');
    }
  });

  it('produces stable ids from PGN content', () => {
    const first = mapPgnGames(SCHOLARS_PGN).games[0]?.id;
    const second = mapPgnGames(SCHOLARS_PGN.replace(/\n/g, '\r\n')).games[0]?.id;
    expect(first).toBe(second);
    expect(mapPgnGames(DRAW_PGN).games[0]?.id).not.toBe(first);
  });

  it('rejects empty, oversized and too-many-games input', () => {
    expect(() => mapPgnGames('   ')).toThrow(PgnImportError);
    expect(() => mapPgnGames('   ')).toThrow('That PGN file is empty.');

    const oversized = 'x'.repeat(MAX_PGN_BYTES + 1);
    expect(() => mapPgnGames(oversized)).toThrow('That PGN file is too large (max 5 MB).');

    const multiByte = 'é'.repeat(MAX_PGN_BYTES / 2 + 1);
    expect(multiByte.length).toBeLessThan(MAX_PGN_BYTES);
    expect(() => mapPgnGames(multiByte)).toThrow('That PGN file is too large (max 5 MB).');

    const chunk = '[Event "x"]\n[White "a"]\n[Black "b"]\n[Result "1-0"]\n\n1. e4 e5 1-0';
    const tooMany = new Array(MAX_PGN_GAMES + 1).fill(chunk).join('\n\n');
    expect(() => mapPgnGames(tooMany)).toThrow(
      `That PGN file has too many games (max ${MAX_PGN_GAMES}).`,
    );
    expect(() => splitPgnGames(tooMany, MAX_PGN_GAMES)).toThrow(PgnImportError);
  });
});

describe('importPgnGames and importPgnFile', () => {
  it('upserts mapped games, dedupes re-imports and reports library totals', async () => {
    const text = `${ENCROISSANT_PGN}\n\n${DRAW_PGN}`;
    const first = await importPgnGames(text, {
      username: 'alexmorgan',
      db,
      importedAt: 5000,
    });
    expect(first).toEqual({ imported: 2, skipped: 0, totalGames: 2 });

    const games = await listLibraryGames(db);
    expect(games.every((game) => game.source === 'pgn')).toBe(true);
    expect(games.every((game) => game.importedAt === 5000)).toBe(true);

    const again = await importPgnGames(text, { username: 'alexmorgan', db });
    expect(again).toEqual({ imported: 2, skipped: 0, totalGames: 2 });
    expect(await getLibraryGameCount(db)).toBe(2);
  });

  it('deduplicates identical games within one PGN file', async () => {
    const result = await importPgnGames(`${SCHOLARS_PGN}\n\n${SCHOLARS_PGN}`, {
      username: 'alexmorgan',
      db,
    });
    expect(result).toEqual({ imported: 1, skipped: 0, totalGames: 1 });
  });

  it('reports skipped games when the file has no usable games', async () => {
    const result = await importPgnGames(
      `[Event "x"]\n[White "a"]\n[Black "b"]\n[Result "*"]\n\n1. e4 *`,
      { db },
    );
    expect(result).toEqual({ imported: 0, skipped: 1, totalGames: 0 });
  });

  it('reads a PGN File and enforces the size limit', async () => {
    const file = new File([SCHOLARS_PGN], 'en-croissant.pgn', { type: 'text/plain' });
    const result = await importPgnFile(file, { username: 'alexmorgan', db });
    expect(result.imported).toBe(1);

    const big = new File(['x'], 'huge.pgn', { type: 'text/plain' });
    Object.defineProperty(big, 'size', { value: MAX_PGN_BYTES + 1 });
    await expect(importPgnFile(big, { db })).rejects.toThrow(
      'That PGN file is too large (max 5 MB).',
    );
  });

  it('aborts PGN imports when the signal is already aborted', async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(
      importPgnGames(SCHOLARS_PGN, { db, signal: controller.signal }),
    ).rejects.toMatchObject({ name: 'AbortError' });
    const file = new File([SCHOLARS_PGN], 'game.pgn', { type: 'text/plain' });
    await expect(importPgnFile(file, { db, signal: controller.signal })).rejects.toMatchObject({
      name: 'AbortError',
    });
    expect(await getLibraryGameCount(db)).toBe(0);
  });
});
