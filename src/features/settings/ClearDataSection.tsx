import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { cx } from '../../components/ui/cx';
import { Dialog } from '../../components/ui/Dialog';
import { db } from '../../db/database';
import { clearAllData } from './backup';
import { errorMessage } from './errorMessage';
import styles from './Settings.module.css';

function countLabel(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

export function ClearDataSection() {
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
      setNotice('All local data cleared.');
    } catch (clearError) {
      setError(errorMessage(clearError, 'Could not clear local data.'));
    } finally {
      setClearing(false);
    }
  };

  const closeDialog = () => {
    if (!clearing) setDialogOpen(false);
  };

  return (
    <Card className={cx(styles.section, styles.dangerSection)} aria-labelledby="clear-heading">
      <div>
        <h2 id="clear-heading" className={styles.sectionTitle}>
          Clear local data
        </h2>
        <p className={styles.sectionText}>
          Remove every game, analysis, puzzle, review event and saved setting from this browser.
          Your theme preference stays. Export a backup first if you might want your data back.
        </p>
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
          Clear all local data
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
        title="Clear all local data?"
        onClose={closeDialog}
        footer={
          <>
            <Button variant="ghost" disabled={clearing} onClick={closeDialog}>
              Cancel
            </Button>
            <Button variant="danger" loading={clearing} onClick={() => void handleClear()}>
              Delete everything
            </Button>
          </>
        }
      >
        <p>
          This permanently removes {countLabel(stored.games, 'game')},{' '}
          {countLabel(stored.analyses, 'analysis', 'analyses')},{' '}
          {countLabel(stored.puzzles, 'puzzle')} and your review history from this browser.
        </p>
        <p>This cannot be undone.</p>
      </Dialog>
    </Card>
  );
}
