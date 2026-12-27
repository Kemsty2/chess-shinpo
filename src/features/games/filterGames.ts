import type { AnalysisEntity, GameEntity, GameOutcome, TimeClass } from '../../db/database';

export type AnalysisFilter = 'all' | 'analyzed' | 'unanalyzed';

export interface GameLibraryFilters {
  search: string;
  timeClass: TimeClass | 'all';
  outcome: GameOutcome | 'all';
  /** Filter by completed analysis status; defaults to all. */
  analysis?: AnalysisFilter;
  /** Local date in YYYY-MM-DD form, or empty for no lower bound. */
  fromDate: string;
  /** Local date in YYYY-MM-DD form, or empty for no upper bound. */
  toDate: string;
}

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Parses a YYYY-MM-DD date input into Unix seconds (local timezone).
 * Returns null for empty or invalid dates so the bound is ignored.
 */
export function parseDateBoundarySeconds(value: string, endOfDay: boolean): number | null {
  const match = DATE_PATTERN.exec(value.trim());
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;

  const date = endOfDay
    ? new Date(year, month - 1, day, 23, 59, 59, 0)
    : new Date(year, month - 1, day, 0, 0, 0, 0);

  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return null;
  }

  return Math.floor(date.getTime() / 1000);
}

export function getOpponentUsername(game: GameEntity): string {
  return game.userColor === 'white' ? game.black.username : game.white.username;
}

export function filterGames(
  games: GameEntity[],
  filters: GameLibraryFilters,
  analysesById: ReadonlyMap<string, AnalysisEntity> = new Map<string, AnalysisEntity>(),
): GameEntity[] {
  const search = filters.search.trim().toLowerCase();
  const fromSeconds = parseDateBoundarySeconds(filters.fromDate, false);
  const toSeconds = parseDateBoundarySeconds(filters.toDate, true);
  const analysisFilter = filters.analysis ?? 'all';

  return games.filter((game) => {
    if (filters.timeClass !== 'all' && game.timeClass !== filters.timeClass) return false;
    if (filters.outcome !== 'all' && game.userOutcome !== filters.outcome) return false;
    if (fromSeconds !== null && game.endTime < fromSeconds) return false;
    if (toSeconds !== null && game.endTime > toSeconds) return false;

    if (analysisFilter !== 'all') {
      const analysis = analysesById.get(game.id);
      const analyzed =
        analysis !== undefined &&
        analysis.status === 'done' &&
        analysis.analyzedMoves >= analysis.totalMoves;
      if (analysisFilter === 'analyzed' && !analyzed) return false;
      if (analysisFilter === 'unanalyzed' && analyzed) return false;
    }

    if (search !== '') {
      const haystack = [
        getOpponentUsername(game),
        game.white.username,
        game.black.username,
        game.opening ?? '',
        game.eco ?? '',
        game.timeControl,
        game.timeClass,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(search)) return false;
    }

    return true;
  });
}
