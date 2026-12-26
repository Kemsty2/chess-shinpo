import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Button } from '../../components/ui/Button';
import { Pill } from '../../components/ui/Pill';
import { ProgressBar } from '../../components/ui/ProgressBar';
import { AlertIcon, ArrowRightIcon, CheckIcon } from '../../components/ui/icons';
import type { ProfileEntity } from '../../db/database';
import { isValidChesscomUsername } from '../../db/repositories';
import { formatLastSynced, monthLabelFromArchiveUrl } from '../games/format';
import { describeSyncError, isAbortError } from './chesscom';
import { syncChesscomGames, type MonthsBack, type SyncProgress } from './sync';
import styles from './SyncPanel.module.css';

export interface SyncPanelProps {
  profile: ProfileEntity | null;
}

const RANGES: Array<{ value: MonthsBack; label: string }> = [
  { value: 3, label: '3 months' },
  { value: 6, label: '6 months' },
  { value: 12, label: '12 months' },
  { value: 'all', label: 'All' },
];

const USERNAME_ERROR = 'Enter a valid chess.com username (letters, numbers, _ or -).';

type SyncStatus = 'idle' | 'syncing' | 'success' | 'error';

function plural(count: number, singular: string, pluralForm: string): string {
  return count === 1 ? singular : pluralForm;
}

export function SyncPanel({ profile }: SyncPanelProps) {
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
  const [inlineError, setInlineError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  const syncing = status === 'syncing';

  const clearBanner = () => {
    if (status !== 'syncing') {
      setStatus('idle');
      setInlineError(null);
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
      setInlineError(USERNAME_ERROR);
      return;
    }

    setStatus('syncing');
    setMessage(null);
    setInlineError(null);
    setProgress(null);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const result = await syncChesscomGames({
        username: trimmed,
        monthsBack,
        signal: controller.signal,
        onProgress: setProgress,
      });

      if (result.monthsFetched === 0) {
        setMessage(`No public games found for ${result.username} yet.`);
      } else {
        setMessage(
          `Sync complete — ${result.savedGames} ${plural(result.savedGames, 'game', 'games')} from ` +
            `${result.monthsFetched} ${plural(result.monthsFetched, 'month', 'months')}. ` +
            `Library: ${result.totalGames} ${plural(result.totalGames, 'game', 'games')}.`,
        );
      }
      setStatus('success');
    } catch (error) {
      if (isAbortError(error)) {
        setStatus('idle');
        setMessage('Sync cancelled. Your existing library is unchanged.');
        return;
      }
      setStatus('error');
      setInlineError(describeSyncError(error));
    } finally {
      abortRef.current = null;
      setProgress(null);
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

  const invalidInput = status === 'error' && inlineError === USERNAME_ERROR;
  const matchesProfile =
    profile !== null &&
    profile.chesscomUsername !== '' &&
    profile.chesscomUsername === username.trim().toLowerCase();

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
            Public games only · no login needed.
            {matchesProfile && profile ? ` ${formatLastSynced(profile.lastSyncedAt)}.` : ''}
          </p>
        </div>

        <fieldset className={styles.rangeField} disabled={syncing}>
          <legend className={styles.label}>How far back</legend>
          <div className={styles.pillRow}>
            {RANGES.map((range) => (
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
        </fieldset>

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

        {inlineError && (
          <div className={styles.errorBanner} role="alert">
            <AlertIcon />
            <span>{inlineError}</span>
          </div>
        )}

        {message && !syncing && (
          <div className={styles.successBanner} role="status" aria-live="polite">
            <CheckIcon />
            <span>{message}</span>
          </div>
        )}
      </form>
    </section>
  );
}
