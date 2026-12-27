import { useEffect, useRef, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { useI18n } from '../../i18n';
import { downloadTextFile } from '../../lib/download';
import { backupFileName, createBackup, serializeBackup, summarizeBackup } from '../settings/backup';
import { errorMessage } from '../settings/errorMessage';
import { DATA_PROTECTION_DISMISSED_KEY } from '../settings/storage';
import { usePersistentStorage } from '../settings/usePersistentStorage';
import styles from './Home.module.css';

export { DATA_PROTECTION_DISMISSED_KEY };

function wasDismissed(): boolean {
  try {
    return window.localStorage.getItem(DATA_PROTECTION_DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

export function KeepDataCard() {
  const { t } = useI18n();
  const [dismissed, setDismissed] = useState(wasDismissed);
  const {
    status,
    busy: persistBusy,
    notice,
    error,
    setNotice,
    setError,
    requestPersist,
  } = usePersistentStorage();
  const [exporting, setExporting] = useState(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  if (dismissed) return null;

  const busy = persistBusy || exporting;

  const dismiss = () => {
    setDismissed(true);
    try {
      window.localStorage.setItem(DATA_PROTECTION_DISMISSED_KEY, '1');
    } catch {
      // Storage may be unavailable in private browsing; dismissal still holds for this mount.
    }
  };

  const handleExport = async () => {
    setExporting(true);
    setNotice(null);
    setError(null);
    try {
      const backup = await createBackup();
      downloadTextFile(backupFileName(new Date(backup.exportedAt)), serializeBackup(backup));
      const counts = summarizeBackup(backup);
      if (mountedRef.current) {
        setNotice(
          t('home.keepData.exportNotice', {
            games: t('common.units.gameCount', { count: counts.games }),
            puzzles: t('home.keepData.puzzleCount', { count: counts.puzzles }),
          }),
        );
      }
    } catch (exportError) {
      if (mountedRef.current) {
        setError(errorMessage(exportError, t('home.keepData.exportError')));
      }
    } finally {
      if (mountedRef.current) setExporting(false);
    }
  };

  const storageReady = status !== null && status.supported;
  const persisted = status?.persisted === true;

  return (
    <Card className={styles.keepCard} aria-labelledby="keep-data-heading">
      <div className={styles.keepCopy}>
        <span className={styles.kicker}>{t('home.keepData.kicker')}</span>
        <h2 id="keep-data-heading" className={styles.sectionTitle}>
          {t('home.keepData.title')}
        </h2>
        <p className={styles.sectionText}>{t('home.keepData.text')}</p>
        {persisted && <p className={styles.keepStatus}>{t('home.keepData.persisted')}</p>}
      </div>

      <div className={styles.keepActions}>
        <Button
          variant="secondary"
          loading={persistBusy}
          disabled={busy || !storageReady || persisted}
          onClick={() => void requestPersist()}
        >
          {persisted ? t('home.keepData.protected') : t('home.keepData.keep')}
        </Button>
        <Button
          variant="secondary"
          loading={exporting}
          disabled={busy}
          onClick={() => void handleExport()}
        >
          {t('home.keepData.export')}
        </Button>
        <Button variant="ghost" disabled={busy} onClick={dismiss}>
          {t('home.keepData.dontShowAgain')}
        </Button>
      </div>

      {notice && (
        <p className={styles.keepNotice} role="status">
          {notice}
        </p>
      )}
      {error && (
        <p className={styles.keepError} role="alert">
          {error}
        </p>
      )}
    </Card>
  );
}
