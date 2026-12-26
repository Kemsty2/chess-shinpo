import type { MonthsBack, SyncResult } from './sync';

export const IMPORT_RANGES: Array<{ value: MonthsBack; label: string }> = [
  { value: 3, label: '3 months' },
  { value: 6, label: '6 months' },
  { value: 12, label: '12 months' },
  { value: 'all', label: 'All' },
];

export interface ImportActionProps {
  /** Target for the post-import "Analyze next game" action (newest unanalyzed game). */
  analyzeGameId?: string | null;
  browseLabel?: string;
  onOpenGame?: (gameId: string) => void;
  onBrowseLibrary?: () => void;
  /**
   * Fired after an import saved at least one game. Not fired for empty,
   * failed, or cancelled imports.
   */
  onImported?: () => void;
  /**
   * Fired when a sync or PGN import starts (true) and settles (false),
   * including errors and cancellations. PGN imports use this too, so the name
   * describes the UI busy state rather than only chess.com/Lichess syncing.
   */
  onBusyChange?: (busy: boolean) => void;
}

export interface ImportBannerError {
  kind: 'validation' | 'import';
  message: string;
  retryable: boolean;
}

export function plural(count: number, singular: string, pluralForm: string): string {
  return count === 1 ? singular : pluralForm;
}

export function rangeLabel(monthsBack: MonthsBack): string {
  return monthsBack === 'all' ? 'All months' : `Last ${monthsBack} months`;
}

export function chesscomRangeHelp(): string {
  return '6 months is usually enough to start. All can take longer on a large account.';
}

export function lichessRangeHelp(): string {
  return '6 months is usually enough to start. All looks back all-time, capped at your latest 1000 games.';
}

export function chesscomZeroResultMessage(
  result: Pick<SyncResult, 'username' | 'monthsFetched'>,
  monthsBack: MonthsBack,
): string {
  if (result.monthsFetched === 0) {
    return `No public standard games found for ${result.username} yet. Try another import source or add a PGN file.`;
  }
  return monthsBack === 'all'
    ? `No standard chess.com games found for ${result.username}. Try another import source or add a PGN file.`
    : `No standard chess.com games found for ${result.username} in this range. Try a wider range or add a PGN file.`;
}

export function lichessZeroResultMessage(username: string, monthsBack: MonthsBack): string {
  return monthsBack === 'all'
    ? `No standard Lichess games found for ${username}. Try another import source or add a PGN file.`
    : `No standard Lichess games found for ${username} in this range. Try a wider range or pick another source.`;
}

/** Reads a storage quota error from rejected IndexedDB writes. */
export function isStorageQuotaError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const record = error as { name?: unknown; message?: unknown };
  if (record.name === 'QuotaExceededError') return true;
  return typeof record.message === 'string' && /quota|storage.*full/i.test(record.message);
}

/**
 * Replaces the generic fallback with a storage-specific message when an
 * IndexedDB write fails because the browser is out of space or unavailable.
 */
export function describeUnexpectedImportError(error: unknown, fallback: string): string {
  if (isStorageQuotaError(error)) {
    return 'Your browser storage is full or unavailable. Free up space or export a backup, then try again.';
  }
  return fallback;
}

export function describePartialSync(
  partial: SyncResult,
  causeMessage: string,
  retryable: boolean,
): string {
  const months = plural(partial.monthsFetched, 'month', 'months');
  let progress: string;
  if (partial.savedGames > 0 && partial.monthsFetched > 0) {
    progress = `Imported ${partial.savedGames} ${plural(partial.savedGames, 'game', 'games')} from ${partial.monthsFetched} ${months} before the sync stopped.`;
  } else if (partial.savedGames > 0) {
    progress = `Imported ${partial.savedGames} ${plural(partial.savedGames, 'game', 'games')} before the sync stopped.`;
  } else if (partial.monthsFetched > 0) {
    progress = `Checked ${partial.monthsFetched} ${months} before the sync stopped; 0 standard games imported.`;
  } else {
    progress = 'The sync stopped before any games were imported.';
  }
  const retryHint = retryable ? ' Retry to finish the remaining months.' : '';
  return `${progress} ${causeMessage}${retryHint}`;
}

export function describeCancelledSync(partial?: SyncResult): string {
  if (partial && partial.savedGames > 0) {
    return `Sync cancelled after importing ${partial.savedGames} ${plural(partial.savedGames, 'game', 'games')}. Your library keeps the games already imported.`;
  }
  return 'Sync cancelled. Your existing library is unchanged.';
}
