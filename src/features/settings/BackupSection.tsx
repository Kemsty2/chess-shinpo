import { useRef, useState, type ChangeEvent } from 'react';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Dialog } from '../../components/ui/Dialog';
import { useI18n } from '../../i18n';
import { downloadTextFile } from '../../lib/download';
import {
  applyBackup,
  backupFileName,
  createBackup,
  importBackupFile,
  serializeBackup,
  summarizeBackup,
  type BackupCounts,
  type BackupFile,
} from './backup';
import { countLabel, type Translate } from './countLabel';
import { errorMessage } from './errorMessage';
import styles from './Settings.module.css';

function exportSummary(t: Translate, counts: BackupCounts): string {
  return t('settings.backup.exportSummary', {
    games: countLabel(t, counts.games, 'game'),
    puzzles: countLabel(t, counts.puzzles, 'puzzle'),
  });
}

function importSummary(t: Translate, counts: BackupCounts): string {
  return t('settings.backup.importSummary', {
    games: countLabel(t, counts.games, 'game'),
    analyses: countLabel(t, counts.analyses, 'analysis'),
    puzzles: countLabel(t, counts.puzzles, 'puzzle'),
  });
}

type BackupBusy = 'export' | 'import' | null;

export function BackupSection() {
  const { t, locale } = useI18n();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<BackupBusy>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendingImport, setPendingImport] = useState<BackupFile | null>(null);

  const handleExport = async () => {
    setNotice(null);
    setError(null);
    setBusy('export');
    try {
      const backup = await createBackup();
      downloadTextFile(backupFileName(new Date(backup.exportedAt)), serializeBackup(backup));
      setNotice(
        t('settings.backup.notices.exported', {
          summary: exportSummary(t, summarizeBackup(backup)),
        }),
      );
    } catch (exportError) {
      setError(errorMessage(exportError, t('settings.backup.errors.export')));
    } finally {
      setBusy(null);
    }
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setNotice(null);
    setError(null);
    try {
      const backup = await importBackupFile(file);
      setPendingImport(backup);
    } catch (importError) {
      setError(errorMessage(importError, t('settings.backup.errors.read')));
    }
  };

  const closeImportDialog = () => {
    if (busy !== 'import') setPendingImport(null);
  };

  const handleConfirmImport = async () => {
    if (!pendingImport) return;
    setBusy('import');
    try {
      const counts = await applyBackup(pendingImport);
      setPendingImport(null);
      setNotice(
        t('settings.backup.notices.imported', {
          summary: exportSummary(t, counts),
        }),
      );
    } catch (importError) {
      setPendingImport(null);
      setError(errorMessage(importError, t('settings.backup.errors.import')));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card id="settings-backup" className={styles.section} aria-labelledby="backup-heading">
      <div>
        <h2 id="backup-heading" className={styles.sectionTitle}>
          {t('settings.backup.title')}
        </h2>
        <p className={styles.sectionText}>{t('settings.backup.description')}</p>
      </div>

      <div className={styles.actions}>
        <Button
          variant="primary"
          loading={busy === 'export'}
          disabled={busy !== null}
          onClick={() => void handleExport()}
        >
          {t('settings.backup.exportButton')}
        </Button>
        <Button
          variant="secondary"
          disabled={busy !== null}
          onClick={() => fileInputRef.current?.click()}
        >
          {t('settings.backup.importButton')}
        </Button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          className="sr-only"
          aria-label={t('settings.backup.chooseFile')}
          onChange={(event) => void handleFileChange(event)}
        />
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
        open={pendingImport !== null}
        title={t('settings.backup.dialog.title')}
        onClose={closeImportDialog}
        footer={
          <>
            <Button variant="ghost" disabled={busy === 'import'} onClick={closeImportDialog}>
              {t('settings.actions.cancel')}
            </Button>
            <Button
              variant="danger"
              loading={busy === 'import'}
              onClick={() => void handleConfirmImport()}
            >
              {t('settings.backup.dialog.confirm')}
            </Button>
          </>
        }
      >
        {pendingImport && (
          <>
            <p>
              {t('settings.backup.dialog.summary', {
                summary: importSummary(t, summarizeBackup(pendingImport)),
                date: new Date(pendingImport.exportedAt).toLocaleDateString(locale),
              })}
            </p>
            <p>{t('settings.backup.dialog.warning')}</p>
          </>
        )}
      </Dialog>
    </Card>
  );
}
