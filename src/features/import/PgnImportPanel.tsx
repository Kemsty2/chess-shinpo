import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Button } from '../../components/ui/Button';
import { Pill } from '../../components/ui/Pill';
import { AlertIcon, ArrowRightIcon, CheckIcon } from '../../components/ui/icons';
import type { UserColor } from '../../db/database';
import { useI18n, type TranslationKey, type TranslationParams } from '../../i18n';
import { isAbortError } from '../../lib/abort';
import { importPgnFile, PgnImportError, type PgnImportResult } from './pgnImport';
import {
  describeUnexpectedImportError,
  type ImportActionProps,
  type ImportBannerError,
} from './importShared';
import styles from './SyncPanel.module.css';

type ImportStatus = 'idle' | 'importing' | 'success' | 'info' | 'error';

export type PgnImportPanelProps = ImportActionProps;

type Translate = (key: TranslationKey, params?: TranslationParams) => string;

function successMessage(result: PgnImportResult, t: Translate): string {
  if (result.imported === 0) {
    const skipped =
      result.skipped > 0 ? t('import.counts.skippedParenthetical', { count: result.skipped }) : '';
    return t('import.pgn.noGames', { skipped });
  }
  const skipped =
    result.skipped > 0 ? t('import.counts.skippedSuffix', { count: result.skipped }) : '';
  return t('import.pgn.summary', {
    count: result.imported,
    skipped,
    total: t('import.counts.games', { count: result.totalGames }),
  });
}

export function PgnImportPanel({
  analyzeGameId = null,
  browseLabel,
  onOpenGame,
  onBrowseLibrary,
  onImported,
  onBusyChange,
}: PgnImportPanelProps) {
  const { t } = useI18n();
  const resolvedBrowseLabel = browseLabel ?? t('import.actions.viewLibrary');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);
  const [file, setFile] = useState<File | null>(null);
  const [username, setUsername] = useState('');
  const [fallbackColor, setFallbackColor] = useState<UserColor>('white');
  const [status, setStatus] = useState<ImportStatus>('idle');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<ImportBannerError | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      abortRef.current?.abort();
    };
  }, []);

  const importing = status === 'importing';

  const clearBanner = () => {
    if (!importing) {
      setStatus('idle');
      setError(null);
      setMessage(null);
    }
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const selected = event.target.files?.[0];
    event.target.value = '';
    if (!selected) return;
    setFile(selected);
    clearBanner();
  };

  const handleUsernameChange = (value: string) => {
    setUsername(value);
    clearBanner();
  };

  const handleFallbackColor = (color: UserColor) => {
    setFallbackColor(color);
    clearBanner();
  };

  const runImport = async () => {
    if (!file) {
      setStatus('error');
      setMessage(null);
      setError({
        kind: 'validation',
        message: t('import.validation.choosePgnFile'),
        retryable: false,
      });
      return;
    }

    setStatus('importing');
    setError(null);
    setMessage(null);
    onBusyChange?.(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const result = await importPgnFile(file, {
        username: username.trim() === '' ? undefined : username,
        fallbackColor,
        signal: controller.signal,
      });
      if (!mountedRef.current) return;
      setStatus(result.imported === 0 ? 'info' : 'success');
      setMessage(successMessage(result, t));
      if (result.imported > 0) onImported?.();
    } catch (importError) {
      if (!mountedRef.current || isAbortError(importError)) return;
      if (!(importError instanceof PgnImportError)) {
        console.error('PGN import failed:', importError);
      }
      const message =
        importError instanceof PgnImportError
          ? importError.message
          : describeUnexpectedImportError(importError, t('import.pgn.importFailed'));
      setStatus('error');
      setMessage(null);
      setError({
        kind: 'import',
        message,
        retryable: !(importError instanceof PgnImportError),
      });
    } finally {
      abortRef.current = null;
      if (mountedRef.current) onBusyChange?.(false);
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!importing) void runImport();
  };

  const showSuccess = status === 'success';
  const showInfo = status === 'info';

  return (
    <section className={styles.panel} aria-label={t('import.pgn.sectionLabel')}>
      <form className={styles.form} onSubmit={handleSubmit} noValidate>
        <div className={styles.field}>
          <span className={styles.label}>{t('import.pgn.fileLabel')}</span>
          <div className={styles.inputRow}>
            <Button
              type="button"
              variant="secondary"
              disabled={importing}
              onClick={() => fileInputRef.current?.click()}
            >
              {t('import.actions.choosePgnFile')}
            </Button>
            <span className={styles.fileName} aria-live="polite">
              {file ? file.name : t('import.pgn.noFileSelected')}
            </span>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".pgn,text/plain"
            className="sr-only"
            aria-label={t('import.actions.choosePgnFile')}
            aria-describedby="pgn-file-help"
            tabIndex={-1}
            disabled={importing}
            onChange={handleFileChange}
          />
          <p id="pgn-file-help" className={styles.help}>
            {t('import.pgn.fileHelp')}
          </p>
        </div>

        <div className={styles.field}>
          <label htmlFor="pgn-username" className={styles.label}>
            {t('import.pgn.usernameLabel')}
          </label>
          <input
            id="pgn-username"
            name="pgnUsername"
            className={styles.input}
            value={username}
            onChange={(event) => handleUsernameChange(event.target.value)}
            placeholder={t('import.pgn.usernamePlaceholder')}
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            disabled={importing}
            aria-describedby="pgn-username-help"
          />
          <p id="pgn-username-help" className={styles.help}>
            {t('import.pgn.usernameHelp')}
          </p>
        </div>

        <fieldset className={styles.rangeField} disabled={importing}>
          <legend className={styles.label}>{t('import.pgn.fallbackLegend')}</legend>
          <div className={styles.pillRow}>
            <Pill
              active={fallbackColor === 'white'}
              disabled={importing}
              onClick={() => handleFallbackColor('white')}
            >
              {t('common.colors.white')}
            </Pill>
            <Pill
              active={fallbackColor === 'black'}
              disabled={importing}
              onClick={() => handleFallbackColor('black')}
            >
              {t('common.colors.black')}
            </Pill>
          </div>
        </fieldset>

        <div>
          <Button type="submit" loading={importing} disabled={importing}>
            {importing ? t('import.actions.importing') : t('import.actions.importPgn')}
          </Button>
        </div>

        {error && (
          <div className={styles.errorBanner} role="alert">
            <AlertIcon />
            <div className={styles.bannerBody}>
              <span>{error.message}</span>
              {!importing && (error.retryable || (error.kind === 'import' && onBrowseLibrary)) && (
                <div className={styles.bannerActions}>
                  {error.retryable && (
                    <Button variant="secondary" size="sm" onClick={() => void runImport()}>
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

        {message && !importing && (showSuccess || showInfo) && (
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
