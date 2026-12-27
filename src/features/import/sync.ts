import { db as defaultDb, type ChessShinpoDB } from '../../db/database';
import { t } from '../../i18n';
import {
  getLibraryGameCount,
  getSyncedMonthUrls,
  isValidChesscomUsername,
  normalizeUsername,
  recordSyncedMonth,
  saveUsername,
  setLastSyncedAt,
  upsertGames,
} from '../../db/repositories';
import { fetchArchives, fetchMonthlyGames, isAbortError, throwIfAborted } from './chesscom';
import { mapChesscomGames } from './gameMapper';

export type MonthsBack = number | 'all';

export interface SyncProgress {
  stage: 'archives' | 'fetching' | 'saving' | 'done';
  completedMonths: number;
  monthTotal: number;
  savedGames: number;
  skippedGames: number;
  archiveUrl?: string;
}

export interface SyncOptions {
  username: string;
  monthsBack?: MonthsBack;
  fetchImpl?: typeof fetch;
  db?: ChessShinpoDB;
  onProgress?: (progress: SyncProgress) => void;
  signal?: AbortSignal;
  now?: () => number;
}

export interface SyncResult {
  username: string;
  monthsFetched: number;
  monthsSkipped: number;
  savedGames: number;
  skippedGames: number;
  totalGames: number;
}

/**
 * Thrown when a sync fails inside the month loop, possibly before any month was
 * imported. `partial` holds progress so far; completed months are recorded and
 * already-saved games are persisted, so retrying skips completed months.
 * `causeError` is the underlying failure (which may be an AbortError when the
 * user cancels after at least one month or game was saved). Aborts with no
 * progress are rethrown unchanged.
 */
export class SyncInterruptedError extends Error {
  readonly partial: SyncResult;
  readonly causeError: unknown;

  constructor(partial: SyncResult, causeError: unknown) {
    super('Sync interrupted', { cause: causeError });
    this.name = 'SyncInterruptedError';
    this.partial = partial;
    this.causeError = causeError;
  }
}

const DEFAULT_MONTHS_BACK = 6;

export function selectArchives(archives: string[], monthsBack: MonthsBack): string[] {
  const sorted = [...archives].sort();
  if (monthsBack === 'all') return sorted;
  const count = Number.isFinite(monthsBack)
    ? Math.max(1, Math.floor(monthsBack))
    : DEFAULT_MONTHS_BACK;
  return sorted.slice(-count);
}

export async function syncChesscomGames(options: SyncOptions): Promise<SyncResult> {
  const {
    username: rawUsername,
    monthsBack = DEFAULT_MONTHS_BACK,
    fetchImpl,
    db = defaultDb,
    onProgress,
    signal,
    now = () => Date.now(),
  } = options;

  const username = normalizeUsername(rawUsername);
  if (!isValidChesscomUsername(username)) {
    throw new Error(t('import.validation.chesscomUsernameShort'));
  }

  throwIfAborted(signal);
  onProgress?.({
    stage: 'archives',
    completedMonths: 0,
    monthTotal: 0,
    savedGames: 0,
    skippedGames: 0,
  });

  const archives = await fetchArchives(username, { fetchImpl, signal });
  await saveUsername(username, db);

  if (archives.length === 0) {
    const timestamp = now();
    await setLastSyncedAt(username, timestamp, db);
    const totalGames = await getLibraryGameCount(db);
    onProgress?.({
      stage: 'done',
      completedMonths: 0,
      monthTotal: 0,
      savedGames: 0,
      skippedGames: 0,
    });
    return {
      username,
      monthsFetched: 0,
      monthsSkipped: 0,
      savedGames: 0,
      skippedGames: 0,
      totalGames,
    };
  }

  const sortedArchives = [...archives].sort();
  const latestArchive = sortedArchives[sortedArchives.length - 1];
  const selected = selectArchives(archives, monthsBack);
  const syncedUrls = await getSyncedMonthUrls(username, db);
  const toFetch = selected.filter((url) => url === latestArchive || !syncedUrls.has(url));
  const monthsSkipped = selected.length - toFetch.length;

  let savedGames = 0;
  let skippedGames = 0;
  let completedMonths = 0;
  const monthTotal = toFetch.length;

  for (const archiveUrl of toFetch) {
    try {
      throwIfAborted(signal);
      onProgress?.({
        stage: 'fetching',
        completedMonths,
        monthTotal,
        savedGames,
        skippedGames,
        archiveUrl,
      });

      const records = await fetchMonthlyGames(archiveUrl, username, { fetchImpl, signal });
      const importedAt = now();
      const { games, skipped } = mapChesscomGames(records, username, importedAt);
      await upsertGames(games, db);
      // Count saved games before recording the month so a DB failure after
      // upsertGames still reports the games that were actually persisted.
      savedGames += games.length;
      skippedGames += skipped;
      await recordSyncedMonth(
        { url: archiveUrl, username, fetchedAt: importedAt, gameCount: games.length },
        db,
      );
      completedMonths += 1;
      onProgress?.({
        stage: 'saving',
        completedMonths,
        monthTotal,
        savedGames,
        skippedGames,
        archiveUrl,
      });
    } catch (error) {
      const hasProgress = completedMonths > 0 || savedGames > 0;
      if (isAbortError(error) && !hasProgress) throw error;
      let totalGames: number;
      try {
        totalGames = await getLibraryGameCount(db);
      } catch {
        totalGames = 0;
      }
      throw new SyncInterruptedError(
        {
          username,
          monthsFetched: completedMonths,
          monthsSkipped,
          savedGames,
          skippedGames,
          totalGames,
        },
        error,
      );
    }
  }

  const timestamp = now();
  await setLastSyncedAt(username, timestamp, db);
  const totalGames = await getLibraryGameCount(db);

  onProgress?.({
    stage: 'done',
    completedMonths,
    monthTotal,
    savedGames,
    skippedGames,
  });

  return {
    username,
    monthsFetched: monthTotal,
    monthsSkipped,
    savedGames,
    skippedGames,
    totalGames,
  };
}
