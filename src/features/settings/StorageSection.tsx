import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { useI18n } from '../../i18n';
import { formatBytes } from './storage';
import { usePersistentStorage } from './usePersistentStorage';
import styles from './Settings.module.css';

export function StorageSection() {
  const { t } = useI18n();
  const { status, busy, notice, error, requestPersist } = usePersistentStorage();

  return (
    <Card id="settings-storage" className={styles.section} aria-labelledby="storage-heading">
      <div>
        <h2 id="storage-heading" className={styles.sectionTitle}>
          {t('settings.storage.title')}
        </h2>
        <p className={styles.sectionText}>{t('settings.storage.description')}</p>
      </div>

      {status === null ? (
        <p className={styles.hint}>{t('settings.storage.checking')}</p>
      ) : !status.supported ? (
        <p className={styles.hint}>{t('settings.storage.unsupported')}</p>
      ) : (
        <div className={styles.storageBody}>
          <p className={styles.hint}>
            {status.usage !== null && status.quota !== null
              ? t('settings.storage.usage', {
                  usage: formatBytes(status.usage),
                  quota: formatBytes(status.quota),
                })
              : t('settings.storage.usageUnavailable')}
          </p>
          <p className={styles.hint}>
            {status.persisted
              ? t('settings.storage.persisted')
              : t('settings.storage.notPersisted')}
          </p>
          {!status.persisted && (
            <div className={styles.actions}>
              <Button variant="secondary" loading={busy} onClick={() => void requestPersist()}>
                {t('settings.storage.keepButton')}
              </Button>
            </div>
          )}
          {!status.persisted && (
            <p className={styles.hint}>{t('settings.storage.permissionHint')}</p>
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
