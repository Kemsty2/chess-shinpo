import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Button } from '../../components/ui/Button';
import { Pill } from '../../components/ui/Pill';
import { ProgressBar } from '../../components/ui/ProgressBar';
import { AlertIcon, ArrowRightIcon, CheckIcon } from '../../components/ui/icons';
import type { ProfileEntity } from '../../db/database';
import { isValidLichessUsername } from '../../db/repositories';
import { useI18n, type TranslationKey, type TranslationParams } from '../../i18n';
import { formatLastSynced } from '../games/format';
import {
  LichessApiError,
  describeLichessError,
  isAbortError,
  isRetryableLichessError,
} from './lichess';
import {
  IMPORT_RANGES,
  describeCancelledSync,
  describeUnexpectedImportError,
  lichessRangeHelp,
  lichessZeroResultMessage,
  rangeLabel,
  type ImportActionProps,
  type ImportBannerError,
} from './importShared';
import { syncLichessGames, type LichessSyncResult } from './syncLichess';
import type { MonthsBack, SyncProgress } from './sync';
import styles from './SyncPanel.module.css';

export interface LichessSyncPanelProps extends ImportActionProps {
  profile: ProfileEntity | null;
}

type SyncStatus = 'idle' | 'syncing' | 'success' | 'info' | 'error';

type Translate = (key: TranslationKey, params?: TranslationParams) => string;

function successMessage(result: LichessSyncResult, monthsBack: MonthsBack, t: Translate): string {
  if (result.savedGames === 0) {
    return lichessZeroResultMessage(result.username, monthsBack);
  }
  const skipped =
    result.skippedGames > 0 ? t('import.counts.skippedSuffix', { count: result.skippedGames }) : '';
  const capped = result.capped ? t('import.lichess.capped') : '';
  return t('import.lichess.complete', {
    imported: t('import.counts.gamesImported', { count: result.savedGames }),
    skipped,
    total: t('import.counts.games', { count: result.totalGames }),
    capped,
  });
}

export function LichessSyncPanel({
  profile,
  analyzeGameId = null,
  browseLabel,
  onOpenGame,
  onBrowseLibrary,
  onImported,
  onBusyChange,
}: LichessSyncPanelProps) {
  const { t } = useI18n();
  const resolvedBrowseLabel = browseLabel ?? t('import.actions.viewLibrary');
  const profileUsername = profile?.lichessUsername ?? '';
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
    if (!isValidLichessUsername(trimmed)) {
      setStatus('error');
      setMessage(null);
      setError({
        kind: 'validation',
        message: t('import.validation.lichessUsername'),
        retryable: false,
      });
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
      const result = await syncLichessGames({
        username: trimmed,
        monthsBack,
        signal: controller.signal,
        onProgress: (next) => {
          if (mountedRef.current) setProgress(next);
        },
      });
      if (!mountedRef.current) return;
      setMessage(successMessage(result, monthsBack, t));
      setStatus(result.savedGames === 0 ? 'info' : 'success');
      if (result.savedGames > 0) onImported?.();
    } catch (caught) {
      if (!mountedRef.current) return;
      if (isAbortError(caught)) {
        setStatus('info');
        setError(null);
        setMessage(describeCancelledSync());
        return;
      }
      if (!(caught instanceof LichessApiError)) {
        console.error('Lichess sync failed:', caught);
      }
      setStatus('error');
      setMessage(null);
      setError({
        kind: 'import',
        message: describeUnexpectedImportError(caught, describeLichessError(caught)),
        retryable: isRetryableLichessError(caught),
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

  const progressValue = progress?.stage === 'saving' ? 80 : progress ? 40 : 25;
  const progressLabel =
    progress?.stage === 'saving'
      ? t('import.lichess.progressSaving')
      : t('import.lichess.progressFetching');

  const invalidInput = error?.kind === 'validation';
  const matchesProfile =
    profile !== null &&
    profile.lichessUsername !== undefined &&
    profile.lichessUsername !== '' &&
    profile.lichessUsername === username.trim().toLowerCase();
  const showSuccess = status === 'success';
  const showInfo = status === 'info';

  return (
    <section className={styles.panel} aria-label={t('import.lichess.sectionLabel')}>
      <form className={styles.form} onSubmit={handleSubmit} noValidate>
        <div className={styles.field}>
          <label htmlFor="lichess-username" className={styles.label}>
            {t('import.lichess.usernameLabel')}
          </label>
          <div className={styles.inputRow}>
            <input
              id="lichess-username"
              name="lichessUsername"
              className={styles.input}
              value={username}
              onChange={(event) => handleUsernameChange(event.target.value)}
              placeholder={t('import.lichess.usernamePlaceholder')}
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              disabled={syncing}
              aria-invalid={invalidInput ? 'true' : undefined}
              aria-describedby="lichess-username-help"
            />
            <Button
              type="submit"
              loading={syncing}
              disabled={syncing || username.trim() === ''}
              iconRight={!syncing ? <ArrowRightIcon /> : undefined}
            >
              {syncing ? t('import.actions.syncing') : t('import.actions.syncLichess')}
            </Button>
          </div>
          <p id="lichess-username-help" className={styles.help}>
            {t('import.lichess.help')}
            {matchesProfile && profile
              ? ` ${formatLastSynced(profile.lichessLastSyncedAt ?? null)}.`
              : ''}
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
            {showOptions ? t('import.actions.hideOptions') : t('import.actions.moreOptions')}
          </Button>
        </div>

        {showOptions && (
          <fieldset className={styles.rangeField} disabled={syncing}>
            <legend className={styles.label}>{t('import.sync.howFarBack')}</legend>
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
            <p className={styles.help}>{lichessRangeHelp()}</p>
          </fieldset>
        )}

        {syncing && (
          <div className={styles.syncing} role="status" aria-live="polite">
            <div className={styles.syncTop}>
              <span>{progressLabel}</span>
              <Button variant="ghost" size="sm" onClick={handleCancel}>
                {t('import.actions.cancel')}
              </Button>
            </div>
            <ProgressBar
              value={progressValue}
              tone="coral"
              label={t('import.lichess.progressLabel')}
            />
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
                      {t('import.actions.tryAgain')}
                    </Button>
                  )}
                  {error.kind === 'import' && onBrowseLibrary && (
                    <Button variant="secondary" size="sm" onClick={onBrowseLibrary}>
                      {resolvedBrowseLabel}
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
                      {t('import.actions.analyzeNextGame')}
                    </Button>
                  )}
                  {onBrowseLibrary && (
                    <Button variant="secondary" size="sm" onClick={onBrowseLibrary}>
                      {resolvedBrowseLabel}
                    </Button>
                  )}
                </div>
              )}
              {showInfo && onBrowseLibrary && (
                <div className={styles.bannerActions}>
                  <Button variant="secondary" size="sm" onClick={onBrowseLibrary}>
                    {resolvedBrowseLabel}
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
