import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Button } from '../../components/ui/Button';
import { Pill } from '../../components/ui/Pill';
import { AlertIcon, ArrowRightIcon, CheckIcon } from '../../components/ui/icons';
import type { UserColor } from '../../db/database';
import { isAbortError } from '../../lib/abort';
import { importPgnFile, PgnImportError, type PgnImportResult } from './pgnImport';
import {
  describeUnexpectedImportError,
  plural,
  type ImportActionProps,
  type ImportBannerError,
} from './importShared';
import styles from './SyncPanel.module.css';

type ImportStatus = 'idle' | 'importing' | 'success' | 'info' | 'error';

export type PgnImportPanelProps = ImportActionProps;

const CHOOSE_FILE_ERROR = 'Choose a PGN file first.';

function successMessage(result: PgnImportResult): string {
  if (result.imported === 0) {
    const skipped = result.skipped > 0 ? ` (${result.skipped} skipped)` : '';
    return `No standard games found in that PGN file${skipped}. Try another export or source.`;
  }
  const skipped = result.skipped > 0 ? `, ${result.skipped} skipped` : '';
  return (
    `Imported ${result.imported} ${plural(result.imported, 'game', 'games')}${skipped}. ` +
    `Library: ${result.totalGames} ${plural(result.totalGames, 'game', 'games')}.`
  );
}

export function PgnImportPanel({
  analyzeGameId = null,
  browseLabel = 'View library',
  onOpenGame,
  onBrowseLibrary,
  onImported,
  onBusyChange,
}: PgnImportPanelProps) {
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
      setError({ kind: 'validation', message: CHOOSE_FILE_ERROR, retryable: false });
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
      setMessage(successMessage(result));
      if (result.imported > 0) onImported?.();
    } catch (importError) {
      if (!mountedRef.current || isAbortError(importError)) return;
      if (!(importError instanceof PgnImportError)) {
        console.error('PGN import failed:', importError);
      }
      const message =
        importError instanceof PgnImportError
          ? importError.message
          : describeUnexpectedImportError(importError, 'Could not import that PGN file.');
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
    <section className={styles.panel} aria-label="Import PGN games">
      <form className={styles.form} onSubmit={handleSubmit} noValidate>
        <div className={styles.field}>
          <span className={styles.label}>PGN file</span>
          <div className={styles.inputRow}>
            <Button
              type="button"
              variant="secondary"
              disabled={importing}
              onClick={() => fileInputRef.current?.click()}
            >
              Choose PGN file
            </Button>
            <span className={styles.fileName} aria-live="polite">
              {file ? file.name : 'No file selected'}
            </span>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".pgn,text/plain"
            className="sr-only"
            aria-label="Choose PGN file"
            aria-describedby="pgn-file-help"
            tabIndex={-1}
            disabled={importing}
            onChange={handleFileChange}
          />
          <p id="pgn-file-help" className={styles.help}>
            Export to PGN from En Croissant, Lichess or any chess app. Standard chess games only; up
            to 5 MB.
          </p>
        </div>

        <div className={styles.field}>
          <label htmlFor="pgn-username" className={styles.label}>
            Your username (optional)
          </label>
          <input
            id="pgn-username"
            name="pgnUsername"
            className={styles.input}
            value={username}
            onChange={(event) => handleUsernameChange(event.target.value)}
            placeholder="e.g. alexmorgan"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            disabled={importing}
            aria-describedby="pgn-username-help"
          />
          <p id="pgn-username-help" className={styles.help}>
            Used to match you as White or Black in each game. If it doesn&apos;t match, the fallback
            side is used.
          </p>
        </div>

        <fieldset className={styles.rangeField} disabled={importing}>
          <legend className={styles.label}>Fallback side</legend>
          <div className={styles.pillRow}>
            <Pill
              active={fallbackColor === 'white'}
              disabled={importing}
              onClick={() => handleFallbackColor('white')}
            >
              White
            </Pill>
            <Pill
              active={fallbackColor === 'black'}
              disabled={importing}
              onClick={() => handleFallbackColor('black')}
            >
              Black
            </Pill>
          </div>
        </fieldset>

        <div>
          <Button type="submit" loading={importing} disabled={importing}>
            {importing ? 'Importing…' : 'Import PGN games'}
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
