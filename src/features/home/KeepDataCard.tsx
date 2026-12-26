import { useEffect, useRef, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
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

function countLabel(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

export function KeepDataCard() {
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
          `Backup exported — ${countLabel(counts.games, 'game')}, ${countLabel(counts.puzzles, 'puzzle')}.`,
        );
      }
    } catch (exportError) {
      if (mountedRef.current) {
        setError(errorMessage(exportError, 'Could not export your backup.'));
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
        <span className={styles.kicker}>Keep your data</span>
        <h2 id="keep-data-heading" className={styles.sectionTitle}>
          Protect your local library
        </h2>
        <p className={styles.sectionText}>
          Chess Shinpo keeps your games, analyses and puzzles in this browser on this device.
          Request persistent storage so the browser is less likely to clear it, and export a backup
          you can restore anytime.
        </p>
        {persisted && (
          <p className={styles.keepStatus}>Persistent storage is on for this device.</p>
        )}
      </div>

      <div className={styles.keepActions}>
        <Button
          variant="secondary"
          loading={persistBusy}
          disabled={busy || !storageReady || persisted}
          onClick={() => void requestPersist()}
        >
          {persisted ? 'Storage protected' : 'Keep data on this device'}
        </Button>
        <Button
          variant="secondary"
          loading={exporting}
          disabled={busy}
          onClick={() => void handleExport()}
        >
          Export backup
        </Button>
        <Button variant="ghost" disabled={busy} onClick={dismiss}>
          Don&apos;t show again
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
