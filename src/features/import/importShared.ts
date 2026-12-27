import { t } from '../../i18n';
import type { MonthsBack, SyncResult } from './sync';

export const IMPORT_RANGES: Array<{ value: MonthsBack; label: string }> = [
  {
    value: 3,
    get label() {
      return t('import.ranges.months3');
    },
  },
  {
    value: 6,
    get label() {
      return t('import.ranges.months6');
    },
  },
  {
    value: 12,
    get label() {
      return t('import.ranges.months12');
    },
  },
  {
    value: 'all',
    get label() {
      return t('import.ranges.all');
    },
  },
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
  return monthsBack === 'all'
    ? t('import.range.allMonths')
    : t('import.range.lastMonths', { months: monthsBack });
}

export function chesscomRangeHelp(): string {
  return t('import.sync.rangeHelp');
}

export function lichessRangeHelp(): string {
  return t('import.lichess.rangeHelp');
}

export function chesscomZeroResultMessage(
  result: Pick<SyncResult, 'username' | 'monthsFetched'>,
  monthsBack: MonthsBack,
): string {
  if (result.monthsFetched === 0) {
    return t('import.sync.noGamesYet', { username: result.username });
  }
  return monthsBack === 'all'
    ? t('import.sync.noGamesAll', { username: result.username })
    : t('import.sync.noGamesRange', { username: result.username });
}

export function lichessZeroResultMessage(username: string, monthsBack: MonthsBack): string {
  return monthsBack === 'all'
    ? t('import.lichess.noGamesAll', { username })
    : t('import.lichess.noGamesRange', { username });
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
    return t('import.shared.storageQuota');
  }
  return fallback;
}

function gameCount(count: number): string {
  return t('import.counts.games', { count });
}

function monthCount(count: number): string {
  return t('import.counts.months', { count });
}

export function describePartialSync(
  partial: SyncResult,
  causeMessage: string,
  retryable: boolean,
): string {
  let progress: string;
  if (partial.savedGames > 0 && partial.monthsFetched > 0) {
    progress = t('import.shared.partialGamesMonths', {
      games: gameCount(partial.savedGames),
      months: monthCount(partial.monthsFetched),
    });
  } else if (partial.savedGames > 0) {
    progress = t('import.shared.partialGames', {
      games: gameCount(partial.savedGames),
    });
  } else if (partial.monthsFetched > 0) {
    progress = t('import.shared.partialMonths', {
      months: monthCount(partial.monthsFetched),
    });
  } else {
    progress = t('import.shared.partialNone');
  }
  const retryHint = retryable ? ` ${t('import.shared.retryRemaining')}` : '';
  return `${progress} ${causeMessage}${retryHint}`;
}

export function describeCancelledSync(partial?: SyncResult): string {
  if (partial && partial.savedGames > 0) {
    return t('import.shared.cancelledWithGames', {
      games: gameCount(partial.savedGames),
    });
  }
  return t('import.shared.cancelled');
}
