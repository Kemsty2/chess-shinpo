import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ChessShinpoDB, type GameEntity } from './database';
import {
  getGame,
  getGameCount,
  getLibraryGameCount,
  getProfile,
  getSyncedMonthUrls,
  isValidChesscomUsername,
  isValidLichessUsername,
  listGamesForUser,
  listLibraryGames,
  normalizeUsername,
  recordSyncedMonth,
  saveLichessUsername,
  saveUsername,
  setLastSyncedAt,
  setLichessLastSyncedAt,
  upsertGames,
} from './repositories';
import { GAME_DRAW, GAME_LOSS, GAME_WIN, USERNAME } from '../test/fixtures/chesscom';
import { mapChesscomGame } from '../features/import/gameMapper';

let db: ChessShinpoDB;

function gameFrom(record: Parameters<typeof mapChesscomGame>[0], importedAt = 1000): GameEntity {
  const mapped = mapChesscomGame(record, USERNAME, importedAt);
  if (!mapped) throw new Error('fixture did not map');
  return mapped;
}

beforeEach(() => {
  db = new ChessShinpoDB(`chess-shinpo-test-${Math.random().toString(36).slice(2)}`);
});

afterEach(async () => {
  await db.delete();
});

describe('username helpers', () => {
  it('normalizes and validates usernames', () => {
    expect(normalizeUsername('  AlexMorgan  ')).toBe('alexmorgan');
    expect(isValidChesscomUsername('alexmorgan')).toBe(true);
    expect(isValidChesscomUsername('Alex_Morgan-1')).toBe(true);
    expect(isValidChesscomUsername('a')).toBe(false);
    expect(isValidChesscomUsername('bad name')).toBe(false);
    expect(isValidChesscomUsername('bad!name')).toBe(false);
    expect(isValidChesscomUsername('')).toBe(false);
    expect(isValidLichessUsername('Thibault')).toBe(true);
    expect(isValidLichessUsername('Dr_Nykterstein-1')).toBe(true);
    expect(isValidLichessUsername('a')).toBe(false);
    expect(isValidLichessUsername('bad name')).toBe(false);
  });
});

describe('profile repository', () => {
  it('stores a profile and preserves lastSyncedAt for the same username', async () => {
    expect(await getProfile(db)).toBeNull();

    const first = await saveUsername('AlexMorgan', db);
    expect(first.chesscomUsername).toBe('alexmorgan');
    expect(first.lastSyncedAt).toBeNull();

    await setLastSyncedAt('alexmorgan', 123456, db);
    expect((await getProfile(db))?.lastSyncedAt).toBe(123456);

    const same = await saveUsername('alexmorgan', db);
    expect(same.lastSyncedAt).toBe(123456);

    const changed = await saveUsername('newuser', db);
    expect(changed.chesscomUsername).toBe('newuser');
    expect(changed.lastSyncedAt).toBeNull();
    expect(await getProfile(db)).toEqual(changed);
  });

  it('rejects an invalid username', async () => {
    await expect(saveUsername('bad name', db)).rejects.toThrow('Invalid chess.com username');
  });

  it('ignores lastSyncedAt updates when no matching profile exists', async () => {
    await setLastSyncedAt('alexmorgan', 123456, db);
    expect(await getProfile(db)).toBeNull();

    await saveUsername('alexmorgan', db);
    await setLastSyncedAt('differentuser', 999, db);
    expect((await getProfile(db))?.lastSyncedAt).toBeNull();
  });

  it('links a Lichess account without clearing the chess.com account', async () => {
    await saveUsername('alexmorgan', db);
    await setLastSyncedAt('alexmorgan', 111, db);

    const linked = await saveLichessUsername(' Thibault ', db);
    expect(linked).toMatchObject({
      id: 'local',
      chesscomUsername: 'alexmorgan',
      lichessUsername: 'thibault',
      lastSyncedAt: 111,
      lichessLastSyncedAt: null,
    });

    await setLichessLastSyncedAt('thibault', 222, db);
    expect((await getProfile(db))?.lichessLastSyncedAt).toBe(222);

    const chesscomChanged = await saveUsername('newuser', db);
    expect(chesscomChanged).toMatchObject({
      chesscomUsername: 'newuser',
      lichessUsername: 'thibault',
      lichessLastSyncedAt: 222,
      lastSyncedAt: null,
    });

    const switched = await saveLichessUsername('someoneelse', db);
    expect(switched.lichessUsername).toBe('someoneelse');
    expect(switched.lichessLastSyncedAt).toBeNull();
  });

  it('creates a Lichess-only profile with an empty chess.com username', async () => {
    const profile = await saveLichessUsername('Thibault', db);
    expect(profile).toMatchObject({
      id: 'local',
      chesscomUsername: '',
      lichessUsername: 'thibault',
      lastSyncedAt: null,
      lichessLastSyncedAt: null,
    });

    await setLichessLastSyncedAt('differentuser', 999, db);
    expect((await getProfile(db))?.lichessLastSyncedAt).toBeNull();
    await setLichessLastSyncedAt('thibault', 333, db);
    expect((await getProfile(db))?.lichessLastSyncedAt).toBe(333);
  });

  it('rejects invalid Lichess usernames', async () => {
    await expect(saveLichessUsername('bad name', db)).rejects.toThrow('Invalid Lichess username');
  });
});

describe('games repository', () => {
  it('upserts games and lists them sorted newest first', async () => {
    const loss = gameFrom(GAME_LOSS);
    const win = gameFrom(GAME_WIN);
    const draw = gameFrom(GAME_DRAW);

    expect(await upsertGames([], db)).toBe(0);
    expect(await upsertGames([loss, win, draw], db)).toBe(3);

    const all = await listGamesForUser(USERNAME, {}, db);
    expect(all.map((game) => game.id)).toEqual([draw.id, win.id, loss.id]);
    expect(await getGameCount(USERNAME, db)).toBe(3);
    expect(await getGame(win.id, db)).toEqual(win);
    expect(await getGame('missing', db)).toBeNull();
  });

  it('filters by time class and outcome', async () => {
    await upsertGames([gameFrom(GAME_LOSS), gameFrom(GAME_WIN), gameFrom(GAME_DRAW)], db);

    expect((await listGamesForUser(USERNAME, { timeClass: 'blitz' }, db)).map((g) => g.id)).toEqual(
      [GAME_LOSS.uuid],
    );
    expect((await listGamesForUser(USERNAME, { outcome: 'win' }, db)).map((g) => g.id)).toEqual([
      GAME_WIN.uuid,
    ]);
    expect(
      (await listGamesForUser(USERNAME, { timeClass: 'rapid', outcome: 'loss' }, db)).length,
    ).toBe(0);
    expect(
      (await listGamesForUser('someoneelse', { timeClass: 'all', outcome: 'all' }, db)).length,
    ).toBe(0);
  });

  it('keeps games from different accounts separate', async () => {
    const mapped = gameFrom(GAME_LOSS);
    await upsertGames([mapped, { ...mapped, id: 'other-game', username: 'otheruser' }], db);
    expect(await getGameCount(USERNAME, db)).toBe(1);
    expect(await getGameCount('otheruser', db)).toBe(1);
  });

  it('lists the whole library across sources sorted newest first', async () => {
    const chesscom = gameFrom(GAME_LOSS);
    const lichess: GameEntity = {
      ...chesscom,
      id: 'lichess:abc',
      username: 'thibault',
      source: 'lichess',
      endTime: 1767500000,
    };
    const pgn: GameEntity = {
      ...chesscom,
      id: 'pgn:def',
      username: 'pgn',
      source: 'pgn',
      endTime: 1767000000,
    };
    await upsertGames([chesscom, lichess, pgn], db);

    expect((await listLibraryGames(db)).map((game) => game.id)).toEqual([
      lichess.id,
      chesscom.id,
      pgn.id,
    ]);
    expect(await getLibraryGameCount(db)).toBe(3);
  });
});

describe('sync months repository', () => {
  it('records and reads synced month URLs per user', async () => {
    await recordSyncedMonth(
      {
        url: 'https://api.chess.com/pub/player/alexmorgan/games/2026/12',
        username: 'AlexMorgan',
        fetchedAt: 1,
        gameCount: 3,
      },
      db,
    );
    const urls = await getSyncedMonthUrls(USERNAME, db);
    expect(urls).toEqual(new Set(['https://api.chess.com/pub/player/alexmorgan/games/2026/12']));
    expect((await getSyncedMonthUrls('otheruser', db)).size).toBe(0);
  });
});
