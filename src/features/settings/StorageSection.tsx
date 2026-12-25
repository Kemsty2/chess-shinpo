import { useEffect, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { errorMessage } from './errorMessage';
import {
  formatBytes,
  getStorageStatus,
  requestPersistentStorage,
  type StorageStatus,
} from './storage';
import styles from './Settings.module.css';

export function StorageSection() {
  const [status, setStatus] = useState<StorageStatus | null>(null);
  const [busy, setBusy] = useState(false);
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

  const handlePersist = async () => {
    setBusy(true);
    setNotice(null);
    setError(null);
    try {
      const granted = await requestPersistentStorage();
      setStatus(await getStorageStatus());
      setNotice(
        granted
          ? 'Persistent storage is on. Your data is protected from automatic cleanup.'
          : 'The browser declined persistent storage. Your data stays on this device until site data is cleared.',
      );
    } catch (persistError) {
      setError(errorMessage(persistError, 'Could not request persistent storage.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className={styles.section} aria-labelledby="storage-heading">
      <div>
        <h2 id="storage-heading" className={styles.sectionTitle}>
          Storage &amp; offline
        </h2>
        <p className={styles.sectionText}>
          Chess Shinpo keeps your library on this device and caches the app for offline use.
          Requesting persistent storage helps the browser keep your data when space runs low.
        </p>
      </div>

      {status === null ? (
        <p className={styles.hint}>Checking storage…</p>
      ) : !status.supported ? (
        <p className={styles.hint}>
          This browser manages storage automatically. Nothing extra to set up.
        </p>
      ) : (
        <div className={styles.storageBody}>
          <p className={styles.hint}>
            {status.usage !== null && status.quota !== null
              ? `Using ${formatBytes(status.usage)} of ${formatBytes(status.quota)} available on this device.`
              : 'Storage use is not reported by this browser.'}
          </p>
          <p className={styles.hint}>
            {status.persisted
              ? 'Protected from automatic cleanup.'
              : 'May be cleared by the browser if device storage runs low.'}
          </p>
          {!status.persisted && (
            <div className={styles.actions}>
              <Button
                variant="secondary"
                loading={busy}
                onClick={() => void handlePersist()}
              >
                Keep data on this device
              </Button>
            </div>
          )}
          {!status.persisted && (
            <p className={styles.hint}>
              Your browser may ask for permission before marking this site&apos;s storage as
              persistent.
            </p>
          )}
        </div>
      )}

      {notice && (
        <p className={styles.successBanner} role="status">
          {notice}
        </p>
      )}
      {error && (
        <p className={styles.errorBanner} role="alert">
          {error}
        </p>
      )}
    </Card>
  );
}
