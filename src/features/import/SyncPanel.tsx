import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Button } from '../../components/ui/Button';
import { Pill } from '../../components/ui/Pill';
import { ProgressBar } from '../../components/ui/ProgressBar';
import { AlertIcon, ArrowRightIcon, CheckIcon } from '../../components/ui/icons';
import type { ProfileEntity } from '../../db/database';
import { isValidChesscomUsername } from '../../db/repositories';
import { formatLastSynced, monthLabelFromArchiveUrl } from '../games/format';
import {
  ChesscomApiError,
  describeSyncError,
  isAbortError,
  isRetryableSyncError,
} from './chesscom';
import {
  IMPORT_RANGES,
  chesscomRangeHelp,
  chesscomZeroResultMessage,
  describeCancelledSync,
  describePartialSync,
  describeUnexpectedImportError,
  plural,
  rangeLabel,
  type ImportActionProps,
  type ImportBannerError,
} from './importShared';
import {
  SyncInterruptedError,
  syncChesscomGames,
  type MonthsBack,
  type SyncProgress,
} from './sync';
import styles from './SyncPanel.module.css';

export interface SyncPanelProps extends ImportActionProps {
  profile: ProfileEntity | null;
}

const USERNAME_ERROR = 'Enter a valid chess.com username (letters, numbers, _ or -).';

type SyncStatus = 'idle' | 'syncing' | 'success' | 'info' | 'error';

export function SyncPanel({
  profile,
  analyzeGameId = null,
  browseLabel = 'View library',
  onOpenGame,
  onBrowseLibrary,
  onImported,
  onBusyChange,
}: SyncPanelProps) {
  const profileUsername = profile?.chesscomUsername ?? '';
  const [username, setUsername] = useState(profileUsername);
  // Follow profile changes (backup restore, clear data, first sync) without
  // remounting, so an in-panel success message survives the profile update.
  const [syncedProfileUsername, setSyncedProfileUsername] = useState(profileUsername);
  if (syncedProfileUsername !== profileUsername) {
    setSyncedProfileUsername(profileUsername);
    setUsername(profileUsername);
  }
  const [monthsBack, setMonthsBack] = useState<MonthsBack>(6);
  const [status, setStatus] = useState<SyncStatus>('idle');
  const [progress, setProgress] = useState<SyncProgress | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<ImportBannerError | null>(null);
  const [showOptions, setShowOptions] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      abortRef.current?.abort();
    };
  }, []);

  const syncing = status === 'syncing';

  const clearBanner = () => {
    if (status !== 'syncing') {
      setStatus('idle');
      setError(null);
      setMessage(null);
    }
  };

  const handleUsernameChange = (value: string) => {
    setUsername(value);
    clearBanner();
  };

  const handleRangeChange = (value: MonthsBack) => {
    setMonthsBack(value);
    clearBanner();
  };

  const runSync = async () => {
    const trimmed = username.trim();
    if (!isValidChesscomUsername(trimmed)) {
      setStatus('error');
      setMessage(null);
      setError({ kind: 'validation', message: USERNAME_ERROR, retryable: false });
      return;
    }

    setStatus('syncing');
    setMessage(null);
    setError(null);
    setProgress(null);
    onBusyChange?.(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const result = await syncChesscomGames({
        username: trimmed,
        monthsBack,
        signal: controller.signal,
        onProgress: (next) => {
          if (mountedRef.current) setProgress(next);
        },
      });
      if (!mountedRef.current) return;

      if (result.monthsFetched === 0 || result.savedGames === 0) {
        setStatus('info');
        setMessage(chesscomZeroResultMessage(result, monthsBack));
      } else {
        setMessage(
          `Sync complete — ${result.savedGames} ${plural(result.savedGames, 'game', 'games')} from ` +
            `${result.monthsFetched} ${plural(result.monthsFetched, 'month', 'months')}. ` +
            `Library: ${result.totalGames} ${plural(result.totalGames, 'game', 'games')}.`,
        );
        setStatus('success');
        onImported?.();
      }
    } catch (caught) {
      if (!mountedRef.current) return;
      if (isAbortError(caught)) {
        setStatus('info');
        setError(null);
        setMessage(describeCancelledSync());
        return;
      }
      const interrupted = caught instanceof SyncInterruptedError ? caught : null;
      const cause = interrupted ? interrupted.causeError : caught;
      if (interrupted && isAbortError(cause)) {
        setStatus('info');
        setError(null);
        setMessage(describeCancelledSync(interrupted.partial));
        return;
      }

      if (!(cause instanceof ChesscomApiError)) {
        console.error('Chess.com sync failed:', cause);
      }
      const causeMessage = describeUnexpectedImportError(cause, describeSyncError(cause));
      const retryable = isRetryableSyncError(cause);
      const partial =
        interrupted && (interrupted.partial.monthsFetched > 0 || interrupted.partial.savedGames > 0)
          ? interrupted.partial
          : undefined;
      setStatus('error');
      setMessage(null);
      setError({
        kind: 'import',
        message: partial ? describePartialSync(partial, causeMessage, retryable) : causeMessage,
        retryable,
      });
    } finally {
      abortRef.current = null;
      if (mountedRef.current) {
        setProgress(null);
        onBusyChange?.(false);
      }
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!syncing) void runSync();
  };

  const handleCancel = () => {
    abortRef.current?.abort();
  };

  const progressValue =
    progress && progress.monthTotal > 0
      ? Math.round((progress.completedMonths / progress.monthTotal) * 100)
      : 0;

  let progressLabel = 'Preparing sync…';
  if (progress?.stage === 'archives') progressLabel = 'Fetching chess.com archives…';
  if (progress && progress.monthTotal > 0) {
    const month = monthLabelFromArchiveUrl(progress.archiveUrl ?? '');
    progressLabel = `Syncing ${month} · ${progress.completedMonths} of ${progress.monthTotal} ${plural(
      progress.monthTotal,
      'month',
      'months',
    )}`;
  }

  const invalidInput = error?.kind === 'validation';
  const matchesProfile =
    profile !== null &&
    profile.chesscomUsername !== '' &&
    profile.chesscomUsername === username.trim().toLowerCase();
  const showSuccess = status === 'success';
  const showInfo = status === 'info';

  return (
    <section className={styles.panel} aria-label="Sync chess.com games">
      <form className={styles.form} onSubmit={handleSubmit} noValidate>
        <div className={styles.field}>
          <label htmlFor="chesscom-username" className={styles.label}>
            Chess.com username
          </label>
          <div className={styles.inputRow}>
            <input
              id="chesscom-username"
              name="username"
              className={styles.input}
              value={username}
              onChange={(event) => handleUsernameChange(event.target.value)}
              placeholder="e.g. alexmorgan"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              disabled={syncing}
              aria-invalid={invalidInput ? 'true' : undefined}
              aria-describedby="chesscom-username-help"
            />
            <Button
              type="submit"
              loading={syncing}
              disabled={syncing || username.trim() === ''}
              iconRight={!syncing ? <ArrowRightIcon /> : undefined}
            >
              {syncing ? 'Syncing…' : 'Sync games'}
            </Button>
          </div>
          <p id="chesscom-username-help" className={styles.help}>
            Public standard chess games only · no login needed.
            {matchesProfile && profile ? ` ${formatLastSynced(profile.lastSyncedAt)}.` : ''}
          </p>
        </div>

        <div className={styles.optionsRow}>
          <span className={styles.rangeSummary}>{rangeLabel(monthsBack)}</span>
          <Button
            variant="ghost"
            size="sm"
            aria-expanded={showOptions}
            disabled={syncing}
            onClick={() => setShowOptions((open) => !open)}
          >
            {showOptions ? 'Hide options' : 'More options'}
          </Button>
        </div>

        {showOptions && (
          <fieldset className={styles.rangeField} disabled={syncing}>
            <legend className={styles.label}>How far back</legend>
            <div className={styles.pillRow}>
              {IMPORT_RANGES.map((range) => (
                <Pill
                  key={String(range.value)}
                  active={monthsBack === range.value}
                  disabled={syncing}
                  onClick={() => handleRangeChange(range.value)}
                >
                  {range.label}
                </Pill>
              ))}
            </div>
            <p className={styles.help}>{chesscomRangeHelp()}</p>
          </fieldset>
        )}

        {syncing && (
          <div className={styles.syncing} role="status" aria-live="polite">
            <div className={styles.syncTop}>
              <span>{progressLabel}</span>
              <Button variant="ghost" size="sm" onClick={handleCancel}>
                Cancel
              </Button>
            </div>
            <ProgressBar value={progressValue} tone="coral" label="Sync progress" />
          </div>
        )}

        {error && (
          <div className={styles.errorBanner} role="alert">
            <AlertIcon />
            <div className={styles.bannerBody}>
              <span>{error.message}</span>
              {!syncing && (error.retryable || error.kind === 'import') && (
                <div className={styles.bannerActions}>
                  {error.retryable && (
                    <Button variant="secondary" size="sm" onClick={() => void runSync()}>
                      Try again
                    </Button>
                  )}
                  {error.kind === 'import' && onBrowseLibrary && (
                    <Button variant="secondary" size="sm" onClick={onBrowseLibrary}>
                      {browseLabel}
                    </Button>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {message && !syncing && (showSuccess || showInfo) && (
          <div
            className={showSuccess ? styles.successBanner : styles.infoBanner}
            role="status"
            aria-live="polite"
          >
            {showSuccess ? <CheckIcon /> : <AlertIcon />}
            <div className={styles.bannerBody}>
              <span>{message}</span>
              {showSuccess && (analyzeGameId || onBrowseLibrary) && (
                <div className={styles.bannerActions}>
                  {analyzeGameId && onOpenGame && (
                    <Button
                      variant="accent"
                      size="sm"
                      iconRight={<ArrowRightIcon />}
                      onClick={() => onOpenGame(analyzeGameId)}
                    >
                      Analyze next game
                    </Button>
                  )}
                  {onBrowseLibrary && (
                    <Button variant="secondary" size="sm" onClick={onBrowseLibrary}>
                      {browseLabel}
                    </Button>
                  )}
                </div>
              )}
              {showInfo && onBrowseLibrary && (
                <div className={styles.bannerActions}>
                  <Button variant="secondary" size="sm" onClick={onBrowseLibrary}>
                    {browseLabel}
                  </Button>
                </div>
              )}
            </div>
          </div>
        )}
      </form>
    </section>
  );
}
