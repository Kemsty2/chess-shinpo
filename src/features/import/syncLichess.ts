import { db as defaultDb, type ChessShinpoDB } from '../../db/database';
import { t } from '../../i18n';
import {
  getLibraryGameCount,
  isValidLichessUsername,
  normalizeUsername,
  saveLichessUsername,
  setLichessLastSyncedAt,
  upsertGames,
} from '../../db/repositories';
import { fetchLichessGames, LICHESS_SYNC_MAX_GAMES, throwIfAborted } from './lichess';
import { mapLichessGames } from './lichessMapper';
import type { MonthsBack, SyncProgress } from './sync';

export interface LichessSyncOptions {
  username: string;
  monthsBack?: MonthsBack;
  fetchImpl?: typeof fetch;
  db?: ChessShinpoDB;
  onProgress?: (progress: SyncProgress) => void;
  signal?: AbortSignal;
  now?: () => number;
}

export interface LichessSyncResult {
  username: string;
  savedGames: number;
  skippedGames: number;
  totalGames: number;
  /** True when Lichess returned the maximum number of games requested. */
  capped: boolean;
}

const DEFAULT_MONTHS_BACK = 6;

/** Earliest timestamp to request for the selected month range, or undefined for all-time. */
export function lichessSince(now: number, monthsBack: MonthsBack): number | undefined {
  if (monthsBack === 'all') return undefined;
  if (!Number.isFinite(monthsBack)) return undefined;
  const count = Math.max(1, Math.floor(monthsBack));
  const date = new Date(now);
  date.setUTCDate(1);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCMonth(date.getUTCMonth() - (count - 1));
  return date.getTime();
}

export async function syncLichessGames(options: LichessSyncOptions): Promise<LichessSyncResult> {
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
  if (!isValidLichessUsername(username)) {
    throw new Error(t('import.validation.lichessUsernameShort'));
  }

  throwIfAborted(signal);
  onProgress?.({
    stage: 'fetching',
    completedMonths: 0,
    monthTotal: 1,
    savedGames: 0,
    skippedGames: 0,
  });

  const since = lichessSince(now(), monthsBack);
  const records = await fetchLichessGames(username, {
    since,
    max: LICHESS_SYNC_MAX_GAMES,
    fetchImpl,
    signal,
  });
  throwIfAborted(signal);
  await saveLichessUsername(username, db);

  const importedAt = now();
  const { games, skipped } = mapLichessGames(records, username, importedAt);
  throwIfAborted(signal);
  await upsertGames(games, db);

  const savedGames = games.length;
  const skippedGames = skipped;
  const capped = records.length >= LICHESS_SYNC_MAX_GAMES;
  onProgress?.({
    stage: 'saving',
    completedMonths: 1,
    monthTotal: 1,
    savedGames,
    skippedGames,
  });

  await setLichessLastSyncedAt(username, now(), db);
  const totalGames = await getLibraryGameCount(db);

  onProgress?.({
    stage: 'done',
    completedMonths: 1,
    monthTotal: 1,
    savedGames,
    skippedGames,
  });

  return { username, savedGames, skippedGames, totalGames, capped };
}
