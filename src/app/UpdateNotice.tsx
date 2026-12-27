import { Button } from '../components/ui/Button';
import { useI18n } from '../i18n';
import type { VersionChange } from './appVersion';
import styles from './UpdateNotice.module.css';

export interface UpdateNoticeProps {
  change: VersionChange;
  onDismiss: () => void;
}

export function UpdateNotice({ change, onDismiss }: UpdateNoticeProps) {
  const { t } = useI18n();

  return (
    <div className={styles.notice} role="status">
      <p className={styles.text}>
        {t('common.version.updated', {
          previous: change.previousVersion,
          version: change.currentVersion,
        })}
      </p>
      <Button variant="ghost" size="sm" onClick={onDismiss}>
        {t('common.version.dismiss')}
      </Button>
    </div>
  );
}
