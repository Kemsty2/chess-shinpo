import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { formatBytes } from './storage';
import { usePersistentStorage } from './usePersistentStorage';
import styles from './Settings.module.css';

export function StorageSection() {
  const { status, busy, notice, error, requestPersist } = usePersistentStorage();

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
              ? 'Less likely to be cleared automatically.'
              : 'May be cleared by the browser if device storage runs low.'}
          </p>
          {!status.persisted && (
            <div className={styles.actions}>
              <Button variant="secondary" loading={busy} onClick={() => void requestPersist()}>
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
