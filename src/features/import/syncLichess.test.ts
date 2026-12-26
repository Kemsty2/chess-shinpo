import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ChessShinpoDB } from '../../db/database';
import { getLibraryGameCount, getProfile, listLibraryGames } from '../../db/repositories';
import {
  LICHESS_RECORDS,
  LICHESS_SKIPPED_RECORDS,
  lichessNdjson,
  lichessResponse,
} from '../../test/fixtures/lichess';
import { LichessApiError } from './lichess';
import { lichessSince, syncLichessGames } from './syncLichess';
import type { SyncProgress } from './sync';

let db: ChessShinpoDB;

const NOW = Date.UTC(2026, 11, 25, 12, 0, 0);

function fetchLichess(records: unknown[] = [...LICHESS_RECORDS, ...LICHESS_SKIPPED_RECORDS]) {
  return vi.fn(async () => lichessResponse(lichessNdjson(records))) as unknown as typeof fetch;
}

beforeEach(() => {
  db = new ChessShinpoDB(`chess-shinpo-lichess-sync-${Math.random().toString(36).slice(2)}`);
});

afterEach(async () => {
  await db.delete();
});

describe('lichessSince', () => {
  it('computes the first day of the selected calendar month range', () => {
    expect(lichessSince(NOW, 1)).toBe(Date.UTC(2026, 11, 1));
    expect(lichessSince(NOW, 6)).toBe(Date.UTC(2026, 6, 1));
    expect(lichessSince(NOW, 12)).toBe(Date.UTC(2026, 0, 1));
    expect(lichessSince(NOW, 'all')).toBeUndefined();
    expect(lichessSince(NOW, 0)).toBe(Date.UTC(2026, 11, 1));
    expect(lichessSince(NOW, Number.NaN)).toBeUndefined();
  });
});

describe('syncLichessGames', () => {
  it('fetches, saves and dedupes Lichess games with progress updates', async () => {
    const fetchImpl = fetchLichess();
    const progress: SyncProgress[] = [];
    const onProgress = vi.fn((update: SyncProgress) => progress.push(update));

    const result = await syncLichessGames({
      username: ' Thibault ',
      monthsBack: 3,
      fetchImpl,
      db,
      onProgress,
      now: () => NOW,
    });

    expect(result).toEqual({
      username: 'thibault',
      savedGames: 4,
      skippedGames: 4,
      totalGames: 4,
      capped: false,
    });

    const calls = vi.mocked(fetchImpl).mock.calls;
    expect(calls).toHaveLength(1);
    const requestedUrl = calls[0]?.[0] as string;
    expect(requestedUrl).toBe(
      '/api/lichess/games/user/thibault?since=' + Date.UTC(2026, 9, 1) + '&max=1000',
    );
    expect(progress.map((update) => update.stage)).toEqual(['fetching', 'saving', 'done']);
    expect(progress.at(-1)).toMatchObject({
      completedMonths: 1,
      monthTotal: 1,
      savedGames: 4,
      skippedGames: 4,
    });

    const profile = await getProfile(db);
    expect(profile).toMatchObject({
      chesscomUsername: '',
      lichessUsername: 'thibault',
      lichessLastSyncedAt: NOW,
    });
    expect(await getLibraryGameCount(db)).toBe(4);
    const games = await listLibraryGames(db);
    expect(games.map((game) => game.id)).toEqual([
      'lichess:jkl13579',
      'lichess:ghi24680',
      'lichess:def67890',
      'lichess:abc12345',
    ]);
    expect(games.every((game) => game.source === 'lichess')).toBe(true);

    // Re-syncing the same games updates rows instead of duplicating them.
    await syncLichessGames({
      username: 'thibault',
      monthsBack: 'all',
      fetchImpl,
      db,
      now: () => NOW,
    });
    expect(await getLibraryGameCount(db)).toBe(4);
  });

  it('omits since for the all-time range', async () => {
    const fetchImpl = fetchLichess();
    const result = await syncLichessGames({
      username: 'thibault',
      monthsBack: 'all',
      fetchImpl,
      db,
      now: () => NOW,
    });
    expect(result.savedGames).toBe(4);
    const requestedUrl = vi.mocked(fetchImpl).mock.calls[0]?.[0] as string;
    expect(requestedUrl).toBe('/api/lichess/games/user/thibault?max=1000');
  });

  it('handles a valid account with no games', async () => {
    const fetchImpl = fetchLichess([]);
    const result = await syncLichessGames({
      username: 'thibault',
      fetchImpl,
      db,
      now: () => NOW,
    });
    expect(result).toEqual({
      username: 'thibault',
      savedGames: 0,
      skippedGames: 0,
      totalGames: 0,
      capped: false,
    });
    expect((await getProfile(db))?.lichessLastSyncedAt).toBe(NOW);
  });

  it('flags a sync that hit the Lichess game cap', async () => {
    const fetchImpl = fetchLichess(new Array(1000).fill(LICHESS_RECORDS[0]));
    const result = await syncLichessGames({
      username: 'thibault',
      monthsBack: 'all',
      fetchImpl,
      db,
      now: () => NOW,
    });
    expect(result).toMatchObject({ savedGames: 1000, totalGames: 1, capped: true });
  });

  it('does not write or save the profile when aborted after the fetch resolves', async () => {
    const controller = new AbortController();
    const fetchImpl = vi.fn(async () => {
      controller.abort();
      return lichessResponse(lichessNdjson(LICHESS_RECORDS));
    }) as unknown as typeof fetch;

    await expect(
      syncLichessGames({
        username: 'thibault',
        fetchImpl,
        db,
        signal: controller.signal,
      }),
    ).rejects.toMatchObject({ name: 'AbortError' });
    expect(await getProfile(db)).toBeNull();
    expect(await getLibraryGameCount(db)).toBe(0);
  });

  it('rejects invalid usernames before fetching', async () => {
    const fetchImpl = fetchLichess();
    await expect(syncLichessGames({ username: 'bad name', fetchImpl, db })).rejects.toThrow(
      'Enter a valid Lichess username.',
    );
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(await getProfile(db)).toBeNull();
  });

  it('leaves the profile unchanged when the fetch fails or is aborted', async () => {
    const failing = vi.fn(async () => lichessResponse('{}', 404)) as unknown as typeof fetch;
    await expect(
      syncLichessGames({ username: 'missing', fetchImpl: failing, db }),
    ).rejects.toBeInstanceOf(LichessApiError);
    expect(await getProfile(db)).toBeNull();

    const controller = new AbortController();
    controller.abort();
    const fetchImpl = fetchLichess();
    await expect(
      syncLichessGames({
        username: 'thibault',
        fetchImpl,
        db,
        signal: controller.signal,
      }),
    ).rejects.toMatchObject({ name: 'AbortError' });
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(await getProfile(db)).toBeNull();
  });
});
