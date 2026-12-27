import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { cx } from '../../components/ui/cx';
import { Dialog } from '../../components/ui/Dialog';
import { db } from '../../db/database';
import { useI18n } from '../../i18n';
import { clearAllData } from './backup';
import { countLabel } from './countLabel';
import { errorMessage } from './errorMessage';
import styles from './Settings.module.css';

export function ClearDataSection() {
  const { t } = useI18n();
  const counts = useLiveQuery(
    async () => ({
      games: await db.games.count(),
      analyses: await db.analyses.count(),
      puzzles: await db.puzzles.count(),
    }),
    [],
  );
  const [dialogOpen, setDialogOpen] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const stored = counts ?? { games: 0, analyses: 0, puzzles: 0 };

  const handleClear = async () => {
    setClearing(true);
    setError(null);
    try {
      await clearAllData();
      setDialogOpen(false);
      setNotice(t('settings.clearData.notice'));
    } catch (clearError) {
      setError(errorMessage(clearError, t('settings.clearData.error')));
    } finally {
      setClearing(false);
    }
  };

  const closeDialog = () => {
    if (!clearing) setDialogOpen(false);
  };

  return (
    <Card
      id="settings-clear"
      className={cx(styles.section, styles.dangerSection)}
      aria-labelledby="clear-heading"
    >
      <div>
        <h2 id="clear-heading" className={styles.sectionTitle}>
          {t('settings.clearData.title')}
        </h2>
        <p className={styles.sectionText}>{t('settings.clearData.description')}</p>
      </div>

      <div className={styles.actions}>
        <Button
          variant="danger"
          onClick={() => {
            setNotice(null);
            setError(null);
            setDialogOpen(true);
          }}
        >
          {t('settings.clearData.button')}
        </Button>
      </div>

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

      <Dialog
        open={dialogOpen}
        title={t('settings.clearData.dialog.title')}
        onClose={closeDialog}
        footer={
          <>
            <Button variant="ghost" disabled={clearing} onClick={closeDialog}>
              {t('settings.actions.cancel')}
            </Button>
            <Button variant="danger" loading={clearing} onClick={() => void handleClear()}>
              {t('settings.clearData.dialog.confirm')}
            </Button>
          </>
        }
      >
        <p>
          {t('settings.clearData.dialog.summary', {
            games: countLabel(t, stored.games, 'game'),
            analyses: countLabel(t, stored.analyses, 'analysis'),
            puzzles: countLabel(t, stored.puzzles, 'puzzle'),
          })}
        </p>
        <p>{t('settings.clearData.dialog.warning')}</p>
      </Dialog>
    </Card>
  );
}
