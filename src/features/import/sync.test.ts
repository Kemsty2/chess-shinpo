import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ChessShinpoDB } from '../../db/database';
import {
  getGameCount,
  getProfile,
  getSyncedMonthUrls,
  listGamesForUser,
} from '../../db/repositories';
import {
  ARCHIVES,
  GAME_LOSS,
  MONTH_RECORDS,
  PROXY_ARCHIVES,
  PROXY_ARCHIVE_DEC,
  PROXY_ARCHIVE_NOV,
  PROXY_ARCHIVE_OCT,
  PROXY_ARCHIVES_URL,
  USERNAME,
  createFetchMock,
  fakeResponse,
} from '../../test/fixtures/chesscom';
import { SyncInterruptedError, selectArchives, syncChesscomGames, type SyncProgress } from './sync';

let db: ChessShinpoDB;

const ARCHIVES_URL = PROXY_ARCHIVES_URL;
const NOW = 5555;

function standardFetch(
  options: {
    archives?: string[];
    months?: Record<string, unknown[] | Response>;
  } = {},
) {
  const archives = options.archives ?? ARCHIVES;
  const months = options.months ?? {
    [PROXY_ARCHIVE_OCT]: [],
    [PROXY_ARCHIVE_NOV]: [],
    [PROXY_ARCHIVE_DEC]: MONTH_RECORDS,
  };
  return createFetchMock((url) => {
    if (url === ARCHIVES_URL) return fakeResponse({ archives });
    const month = months[url];
    if (month instanceof Object && 'ok' in month && 'status' in month) {
      return month as Response;
    }
    if (month !== undefined) return fakeResponse({ games: month });
    return fakeResponse({}, 404);
  });
}

beforeEach(() => {
  db = new ChessShinpoDB(`chess-shinpo-sync-test-${Math.random().toString(36).slice(2)}`);
});

afterEach(async () => {
  await db.delete();
});

describe('selectArchives', () => {
  it('sorts and selects the most recent N months, or all', () => {
    const input = [PROXY_ARCHIVE_DEC, PROXY_ARCHIVE_OCT, PROXY_ARCHIVE_NOV];
    expect(selectArchives(input, 2)).toEqual([PROXY_ARCHIVE_NOV, PROXY_ARCHIVE_DEC]);
    expect(selectArchives(input, 'all')).toEqual(PROXY_ARCHIVES);
    expect(selectArchives(input, 100)).toEqual(PROXY_ARCHIVES);
    expect(selectArchives(input, 0)).toEqual([PROXY_ARCHIVE_DEC]);
    expect(selectArchives(input, -3)).toEqual([PROXY_ARCHIVE_DEC]);
    expect(selectArchives(input, Number.NaN)).toEqual(PROXY_ARCHIVES);
    expect(input).toEqual([PROXY_ARCHIVE_DEC, PROXY_ARCHIVE_OCT, PROXY_ARCHIVE_NOV]);
  });
});

describe('syncChesscomGames', () => {
  it('fetches the selected recent months, saves the user games and progress', async () => {
    const fetchImpl = standardFetch();
    const progress: SyncProgress[] = [];
    const onProgress = vi.fn((p: SyncProgress) => progress.push(p));

    const result = await syncChesscomGames({
      username: ' AlexMorgan ',
      monthsBack: 2,
      fetchImpl,
      db,
      onProgress,
      now: () => NOW,
    });

    expect(result).toEqual({
      username: USERNAME,
      monthsFetched: 2,
      monthsSkipped: 0,
      savedGames: 3,
      skippedGames: 3,
      totalGames: 3,
    });

    const profile = await getProfile(db);
    expect(profile).toMatchObject({ chesscomUsername: USERNAME, lastSyncedAt: NOW });
    expect(await getGameCount(USERNAME, db)).toBe(3);

    const games = await listGamesForUser(USERNAME, {}, db);
    expect(games.map((game) => game.id).sort()).toEqual(
      ['game-loss-1', 'game-win-2', 'game-draw-3'].sort(),
    );
    expect(games.every((game) => game.importedAt === NOW)).toBe(true);

    expect(await getSyncedMonthUrls(USERNAME, db)).toEqual(
      new Set([PROXY_ARCHIVE_NOV, PROXY_ARCHIVE_DEC]),
    );

    const calledUrls = (fetchImpl as unknown as ReturnType<typeof vi.fn>).mock.calls.map(
      (call) => call[0],
    );
    expect(calledUrls).toEqual([ARCHIVES_URL, PROXY_ARCHIVE_NOV, PROXY_ARCHIVE_DEC]);

    expect(progress.map((p) => p.stage)).toEqual([
      'archives',
      'fetching',
      'saving',
      'fetching',
      'saving',
      'done',
    ]);
    expect(progress[1]).toMatchObject({
      stage: 'fetching',
      completedMonths: 0,
      monthTotal: 2,
      archiveUrl: PROXY_ARCHIVE_NOV,
    });
    expect(progress[2]).toMatchObject({ stage: 'saving', completedMonths: 1, savedGames: 0 });
    expect(progress[4]).toMatchObject({ stage: 'saving', completedMonths: 2, savedGames: 3 });
    expect(progress[5]).toMatchObject({ stage: 'done', completedMonths: 2, savedGames: 3 });
  });

  it('skips already-synced older months on later syncs but refreshes the latest month', async () => {
    await syncChesscomGames({
      username: USERNAME,
      monthsBack: 2,
      fetchImpl: standardFetch(),
      db,
      now: () => NOW,
    });

    const secondFetch = standardFetch();
    const second = await syncChesscomGames({
      username: USERNAME,
      monthsBack: 2,
      fetchImpl: secondFetch,
      db,
      now: () => NOW + 1000,
    });
    expect(second).toMatchObject({ monthsFetched: 1, monthsSkipped: 1, totalGames: 3 });
    const secondUrls = (secondFetch as unknown as ReturnType<typeof vi.fn>).mock.calls.map(
      (call) => call[0],
    );
    expect(secondUrls).toEqual([ARCHIVES_URL, PROXY_ARCHIVE_DEC]);
    expect((await getProfile(db))?.lastSyncedAt).toBe(NOW + 1000);

    const allFetch = standardFetch();
    const all = await syncChesscomGames({
      username: USERNAME,
      monthsBack: 'all',
      fetchImpl: allFetch,
      db,
      now: () => NOW + 2000,
    });
    expect(all).toMatchObject({ monthsFetched: 2, monthsSkipped: 1, totalGames: 3 });
    const allUrls = (allFetch as unknown as ReturnType<typeof vi.fn>).mock.calls.map(
      (call) => call[0],
    );
    expect(allUrls).toEqual([ARCHIVES_URL, PROXY_ARCHIVE_OCT, PROXY_ARCHIVE_DEC]);
    expect((await getSyncedMonthUrls(USERNAME, db)).size).toBe(3);
  });

  it('defaults to six months and handles an empty archive list', async () => {
    const fetchImpl = standardFetch();
    const result = await syncChesscomGames({ username: USERNAME, fetchImpl, db });
    expect(result.monthsFetched).toBe(3);

    const emptyFetch = standardFetch({ archives: [] });
    const progress = vi.fn();
    const emptyDb = new ChessShinpoDB(
      `chess-shinpo-sync-empty-${Math.random().toString(36).slice(2)}`,
    );
    try {
      const empty = await syncChesscomGames({
        username: USERNAME,
        fetchImpl: emptyFetch,
        db: emptyDb,
        onProgress: progress,
      });
      expect(empty).toEqual({
        username: USERNAME,
        monthsFetched: 0,
        monthsSkipped: 0,
        savedGames: 0,
        skippedGames: 0,
        totalGames: 0,
      });
      expect((await getProfile(emptyDb))?.lastSyncedAt).toEqual(expect.any(Number));
      expect(progress.mock.calls.map((call) => call[0].stage)).toEqual(['archives', 'done']);
    } finally {
      await emptyDb.delete();
    }
  });

  it('rejects an invalid username without fetching', async () => {
    const fetchImpl = standardFetch();
    await expect(syncChesscomGames({ username: 'bad name', fetchImpl, db })).rejects.toThrow(
      'valid chess.com username',
    );
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(await getProfile(db)).toBeNull();
  });

  it('does not save a profile when the archives request fails', async () => {
    const fetchImpl = createFetchMock(() => fakeResponse({}, 404));
    await expect(
      syncChesscomGames({ username: USERNAME, fetchImpl, db, now: () => NOW }),
    ).rejects.toMatchObject({ code: 'not_found' });
    expect(await getProfile(db)).toBeNull();
  });

  it('keeps already-saved months when a later month fails', async () => {
    const fetchImpl = standardFetch({
      months: {
        [PROXY_ARCHIVE_NOV]: MONTH_RECORDS,
        [PROXY_ARCHIVE_DEC]: fakeResponse({}, 404),
      },
    });

    const error = await syncChesscomGames({
      username: USERNAME,
      monthsBack: 2,
      fetchImpl,
      db,
      now: () => NOW,
    }).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(SyncInterruptedError);
    const interrupted = error as SyncInterruptedError;
    expect(interrupted.partial).toMatchObject({
      username: USERNAME,
      monthsFetched: 1,
      savedGames: 3,
      totalGames: 3,
    });
    expect(interrupted.causeError).toMatchObject({ code: 'not_found' });

    expect((await getProfile(db))?.lastSyncedAt).toBeNull();
    expect(await getGameCount(USERNAME, db)).toBe(3);
    expect(await getSyncedMonthUrls(USERNAME, db)).toEqual(new Set([PROXY_ARCHIVE_NOV]));
  });

  it('aborts before fetching or between months', async () => {
    const preAborted = new AbortController();
    preAborted.abort();
    const untouchedFetch = standardFetch();
    await expect(
      syncChesscomGames({
        username: USERNAME,
        fetchImpl: untouchedFetch,
        db,
        signal: preAborted.signal,
      }),
    ).rejects.toMatchObject({ name: 'AbortError' });
    expect(untouchedFetch).not.toHaveBeenCalled();

    const controller = new AbortController();
    const abortingFetch = createFetchMock((url) => {
      if (url === ARCHIVES_URL) return fakeResponse({ archives: ARCHIVES });
      controller.abort();
      return fakeResponse({ games: [] });
    });
    const abortError = await syncChesscomGames({
      username: USERNAME,
      monthsBack: 2,
      fetchImpl: abortingFetch,
      db,
      signal: controller.signal,
      now: () => NOW,
    }).catch((caught: unknown) => caught);
    expect(abortError).toBeInstanceOf(SyncInterruptedError);
    const interrupted = abortError as SyncInterruptedError;
    expect(interrupted.partial).toMatchObject({ monthsFetched: 1, savedGames: 0 });
    expect(interrupted.causeError).toMatchObject({ name: 'AbortError' });
    expect(interrupted.cause).toBe(interrupted.causeError);
    expect((await getProfile(db))?.lastSyncedAt).toBeNull();
    expect((await getSyncedMonthUrls(USERNAME, db)).size).toBe(1);
  });

  it('wraps a first-month failure with zero progress', async () => {
    const fetchImpl = standardFetch({
      months: {
        [PROXY_ARCHIVE_NOV]: [],
        [PROXY_ARCHIVE_DEC]: fakeResponse({}, 404),
      },
    });
    const error = await syncChesscomGames({
      username: USERNAME,
      monthsBack: 1,
      fetchImpl,
      db,
      now: () => NOW,
    }).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(SyncInterruptedError);
    const interrupted = error as SyncInterruptedError;
    expect(interrupted.partial).toMatchObject({ monthsFetched: 0, savedGames: 0 });
    expect(interrupted.causeError).toMatchObject({ code: 'not_found' });
  });

  it('saves user games with fallback URL id and mapped fields', async () => {
    const record = { ...GAME_LOSS, uuid: undefined };
    const archives = ['https://api.chess.com/pub/player/alexmorgan/games/2026/12'];
    const fetchImpl = standardFetch({
      archives,
      months: { [PROXY_ARCHIVE_DEC]: [record] },
    });
    const result = await syncChesscomGames({
      username: USERNAME,
      monthsBack: 1,
      fetchImpl,
      db,
      now: () => NOW,
    });
    expect(result.totalGames).toBe(1);
    expect((await listGamesForUser(USERNAME, {}, db))[0]?.id).toBe(record.url);
  });
});
