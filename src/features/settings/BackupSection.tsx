import { useRef, useState, type ChangeEvent } from 'react';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Dialog } from '../../components/ui/Dialog';
import { downloadTextFile } from '../../lib/download';
import {
  applyBackup,
  backupFileName,
  createBackup,
  importBackupFile,
  serializeBackup,
  summarizeBackup,
  type BackupFile,
} from './backup';
import { errorMessage } from './errorMessage';
import styles from './Settings.module.css';

function countLabel(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

function exportSummary(backup: BackupFile): string {
  const counts = summarizeBackup(backup);
  return `${countLabel(counts.games, 'game')}, ${countLabel(counts.puzzles, 'puzzle')}`;
}

function importSummary(backup: BackupFile): string {
  const counts = summarizeBackup(backup);
  return `${countLabel(counts.games, 'game')}, ${countLabel(counts.analyses, 'analysis', 'analyses')}, ${countLabel(counts.puzzles, 'puzzle')}`;
}

type BackupBusy = 'export' | 'import' | null;

export function BackupSection() {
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
      setNotice(`Backup exported — ${exportSummary(backup)}.`);
    } catch (exportError) {
      setError(errorMessage(exportError, 'Could not export your backup.'));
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
      setError(errorMessage(importError, 'Could not read that backup.'));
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
        `Backup imported — ${countLabel(counts.games, 'game')}, ${countLabel(counts.puzzles, 'puzzle')}.`,
      );
    } catch (importError) {
      setPendingImport(null);
      setError(errorMessage(importError, 'Could not import that backup.'));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card className={styles.section} aria-labelledby="backup-heading">
      <div>
        <h2 id="backup-heading" className={styles.sectionTitle}>
          Backup &amp; restore
        </h2>
        <p className={styles.sectionText}>
          Export your games, analyses, puzzles, review history and settings as a JSON file. Engine
          evaluation cache is rebuilt automatically and is not included. Importing a backup replaces
          your current local data.
        </p>
      </div>

      <div className={styles.actions}>
        <Button
          variant="primary"
          loading={busy === 'export'}
          disabled={busy !== null}
          onClick={() => void handleExport()}
        >
          Export backup
        </Button>
        <Button
          variant="secondary"
          disabled={busy !== null}
          onClick={() => fileInputRef.current?.click()}
        >
          Import backup
        </Button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          className="sr-only"
          aria-label="Choose backup file"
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
        title="Import backup?"
        onClose={closeImportDialog}
        footer={
          <>
            <Button variant="ghost" disabled={busy === 'import'} onClick={closeImportDialog}>
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={busy === 'import'}
              onClick={() => void handleConfirmImport()}
            >
              Replace local data
            </Button>
          </>
        }
      >
        {pendingImport && (
          <>
            <p>
              This backup contains {importSummary(pendingImport)}. Exported{' '}
              {new Date(pendingImport.exportedAt).toLocaleDateString()}.
            </p>
            <p>
              Importing replaces all games, analyses, puzzles, review history and settings currently
              stored in this browser.
            </p>
          </>
        )}
      </Dialog>
    </Card>
  );
}
