import { t } from '../i18n';
import {
  db as defaultDb,
  type ChessShinpoDB,
  type GameEntity,
  type GameOutcome,
  type ProfileEntity,
  type SyncMonthEntity,
  type TimeClass,
} from './database';

const USERNAME_PATTERN = /^[a-zA-Z0-9_-]{2,30}$/;

export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidChesscomUsername(raw: string): boolean {
  return USERNAME_PATTERN.test(raw.trim());
}

export function isValidLichessUsername(raw: string): boolean {
  return USERNAME_PATTERN.test(raw.trim());
}

export async function getProfile(db: ChessShinpoDB = defaultDb): Promise<ProfileEntity | null> {
  return (await db.profile.get('local')) ?? null;
}

export async function saveUsername(
  rawUsername: string,
  db: ChessShinpoDB = defaultDb,
): Promise<ProfileEntity> {
  const username = normalizeUsername(rawUsername);
  if (!isValidChesscomUsername(username)) {
    throw new Error(t('common.errors.invalidChesscomUsername'));
  }

  const existing = await db.profile.get('local');
  const now = Date.now();
  const profile: ProfileEntity = {
    ...existing,
    id: 'local',
    chesscomUsername: username,
    lastSyncedAt: existing?.chesscomUsername === username ? existing.lastSyncedAt : null,
    updatedAt: now,
  };
  await db.profile.put(profile);
  return profile;
}

export async function saveLichessUsername(
  rawUsername: string,
  db: ChessShinpoDB = defaultDb,
): Promise<ProfileEntity> {
  const username = normalizeUsername(rawUsername);
  if (!isValidLichessUsername(username)) {
    throw new Error(t('common.errors.invalidLichessUsername'));
  }

  const existing = await db.profile.get('local');
  const profile: ProfileEntity = {
    ...existing,
    id: 'local',
    chesscomUsername: existing?.chesscomUsername ?? '',
    lichessUsername: username,
    lastSyncedAt: existing?.lastSyncedAt ?? null,
    lichessLastSyncedAt:
      existing?.lichessUsername === username ? (existing.lichessLastSyncedAt ?? null) : null,
    updatedAt: Date.now(),
  };
  await db.profile.put(profile);
  return profile;
}

export async function setLichessLastSyncedAt(
  username: string,
  timestamp: number,
  db: ChessShinpoDB = defaultDb,
): Promise<void> {
  const existing = await db.profile.get('local');
  if (!existing || existing.lichessUsername !== normalizeUsername(username)) {
    return;
  }
  await db.profile.put({ ...existing, lichessLastSyncedAt: timestamp, updatedAt: Date.now() });
}

export async function setLastSyncedAt(
  username: string,
  timestamp: number,
  db: ChessShinpoDB = defaultDb,
): Promise<void> {
  const existing = await db.profile.get('local');
  if (!existing || existing.chesscomUsername !== normalizeUsername(username)) {
    return;
  }
  await db.profile.put({ ...existing, lastSyncedAt: timestamp, updatedAt: Date.now() });
}

export async function upsertGames(
  games: GameEntity[],
  db: ChessShinpoDB = defaultDb,
): Promise<number> {
  if (games.length === 0) return 0;
  // A re-sync re-fetches the latest month; keep an existing analysis status
  // instead of resetting already-analyzed games back to pending.
  const existing = await db.games.bulkGet(games.map((game) => game.id));
  const merged = games.map((game, index) => {
    const previous = existing[index];
    if (game.analysisStatus === 'pending' && previous) {
      return { ...game, analysisStatus: previous.analysisStatus };
    }
    return game;
  });
  await db.games.bulkPut(merged);
  return merged.length;
}

export interface GameFilters {
  timeClass?: TimeClass | 'all';
  outcome?: GameOutcome | 'all';
}

export async function listGamesForUser(
  username: string,
  filters: GameFilters = {},
  db: ChessShinpoDB = defaultDb,
): Promise<GameEntity[]> {
  const normalized = normalizeUsername(username);
  const rows = await db.games.where('username').equals(normalized).toArray();
  const timeClass = filters.timeClass ?? 'all';
  const outcome = filters.outcome ?? 'all';

  return rows
    .filter(
      (game) =>
        (timeClass === 'all' || game.timeClass === timeClass) &&
        (outcome === 'all' || game.userOutcome === outcome),
    )
    .sort((a, b) => b.endTime - a.endTime || a.id.localeCompare(b.id));
}

export async function getGame(
  id: string,
  db: ChessShinpoDB = defaultDb,
): Promise<GameEntity | null> {
  return (await db.games.get(id)) ?? null;
}

export async function listAllGames(db: ChessShinpoDB = defaultDb): Promise<GameEntity[]> {
  return db.games.toArray();
}

/** Every imported game across all sources, sorted newest first. */
export async function listLibraryGames(db: ChessShinpoDB = defaultDb): Promise<GameEntity[]> {
  const rows = await db.games.toArray();
  return rows.sort((a, b) => b.endTime - a.endTime || a.id.localeCompare(b.id));
}

export interface AdjacentGames {
  /** 0-based position of the current game in the newest-first library list. */
  index: number;
  total: number;
  /** Next newer game in the library list, if any. */
  newer: GameEntity | null;
  /** Next older game in the library list, if any. */
  older: GameEntity | null;
}

/** Finds the newer/older neighbors of a game within a newest-first list. */
export function findAdjacentGames(
  games: readonly GameEntity[],
  gameId: string,
): AdjacentGames | null {
  const index = games.findIndex((game) => game.id === gameId);
  if (index < 0) return null;
  return {
    index,
    total: games.length,
    newer: index > 0 ? (games[index - 1] ?? null) : null,
    older: index + 1 < games.length ? (games[index + 1] ?? null) : null,
  };
}

export async function getAdjacentGames(
  gameId: string,
  db: ChessShinpoDB = defaultDb,
): Promise<AdjacentGames | null> {
  return findAdjacentGames(await listLibraryGames(db), gameId);
}

export async function getLibraryGameCount(db: ChessShinpoDB = defaultDb): Promise<number> {
  return db.games.count();
}

export async function getGameCount(
  username: string,
  db: ChessShinpoDB = defaultDb,
): Promise<number> {
  return db.games.where('username').equals(normalizeUsername(username)).count();
}

export async function getSyncedMonthUrls(
  username: string,
  db: ChessShinpoDB = defaultDb,
): Promise<Set<string>> {
  const rows = await db.syncMonths.where('username').equals(normalizeUsername(username)).toArray();
  return new Set(rows.map((row) => row.url));
}

export async function recordSyncedMonth(
  entry: SyncMonthEntity,
  db: ChessShinpoDB = defaultDb,
): Promise<void> {
  await db.syncMonths.put({ ...entry, username: normalizeUsername(entry.username) });
}
