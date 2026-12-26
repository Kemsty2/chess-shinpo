import { useEffect, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { downloadTextFile } from '../../lib/download';
import { backupFileName, createBackup, serializeBackup, summarizeBackup } from '../settings/backup';
import { errorMessage } from '../settings/errorMessage';
import {
  getStorageStatus,
  requestPersistentStorage,
  type StorageStatus,
} from '../settings/storage';
import styles from './Home.module.css';

export const DATA_PROTECTION_DISMISSED_KEY = 'chess-shinpo:data-protection-dismissed';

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
  const [status, setStatus] = useState<StorageStatus | null>(null);
  const [busy, setBusy] = useState<'persist' | 'export' | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void getStorageStatus().then((next) => {
      if (active) setStatus(next);
    });
    return () => {
      active = false;
    };
  }, []);

  if (dismissed) return null;

  const dismiss = () => {
    setDismissed(true);
    try {
      window.localStorage.setItem(DATA_PROTECTION_DISMISSED_KEY, '1');
    } catch {
      // Storage may be unavailable in private browsing; dismissal still holds for this mount.
    }
  };

  const handlePersist = async () => {
    setBusy('persist');
    setNotice(null);
    setError(null);
    try {
      const granted = await requestPersistentStorage();
      setStatus(await getStorageStatus());
      setNotice(
        granted
          ? 'Persistent storage is on. Your data is protected from automatic cleanup.'
          : 'The browser declined persistent storage. Export a backup to keep your data safe.',
      );
    } catch (persistError) {
      setError(errorMessage(persistError, 'Could not request persistent storage.'));
    } finally {
      setBusy(null);
    }
  };

  const handleExport = async () => {
    setBusy('export');
    setNotice(null);
    setError(null);
    try {
      const backup = await createBackup();
      downloadTextFile(backupFileName(new Date(backup.exportedAt)), serializeBackup(backup));
      const counts = summarizeBackup(backup);
      setNotice(
        `Backup exported — ${countLabel(counts.games, 'game')}, ${countLabel(counts.puzzles, 'puzzle')}.`,
      );
    } catch (exportError) {
      setError(errorMessage(exportError, 'Could not export your backup.'));
    } finally {
      setBusy(null);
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
          loading={busy === 'persist'}
          disabled={busy !== null || !storageReady || persisted}
          onClick={() => void handlePersist()}
        >
          {persisted ? 'Storage protected' : 'Keep data on this device'}
        </Button>
        <Button
          variant="secondary"
          loading={busy === 'export'}
          disabled={busy !== null}
          onClick={() => void handleExport()}
        >
          Export backup
        </Button>
        <Button variant="ghost" disabled={busy !== null} onClick={dismiss}>
          Not now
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
