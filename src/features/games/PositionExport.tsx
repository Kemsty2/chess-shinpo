import { useId, useState } from 'react';
import type { BoardArrow } from '../../components/chess/Board';
import type { Orientation } from '../../components/chess/board-utils';
import { Button } from '../../components/ui/Button';
import { cx } from '../../components/ui/cx';
import { ChevronDownIcon } from '../../components/ui/icons';
import { useI18n } from '../../i18n';
import { downloadBlob, downloadTextFile } from '../../lib/download';
import { boardPngBlob } from './boardExport';
import styles from './PositionExport.module.css';

function pngErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

export interface PositionExportProps {
  fen: string;
  pgn: string;
  orientation: Orientation;
  lastMove?: { from: string; to: string } | null;
  arrows?: BoardArrow[];
  fileBase: string;
  gameFileBase: string;
  /** Keep the export panel expanded on first render. */
  defaultOpen?: boolean;
}

export function PositionExport({
  fen,
  pgn,
  orientation,
  lastMove = null,
  arrows = [],
  fileBase,
  gameFileBase: gameBase,
  defaultOpen = false,
}: PositionExportProps) {
  const { t } = useI18n();
  const [open, setOpen] = useState(defaultOpen);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [exportingPng, setExportingPng] = useState(false);
  const panelId = useId();

  const clearFeedback = () => {
    setNotice(null);
    setError(null);
  };

  const copyText = async (text: string, success: string, failure: string): Promise<void> => {
    clearFeedback();
    try {
      if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') {
        setError(failure);
        return;
      }
      await navigator.clipboard.writeText(text);
      setNotice(success);
    } catch {
      setError(failure);
    }
  };

  const handleCopyFen = () =>
    copyText(fen, t('games.export.fenCopied'), t('games.export.fenCopyError'));
  const handleCopyPgn = () =>
    copyText(pgn, t('games.export.pgnCopied'), t('games.export.pgnCopyError'));

  const handleDownloadFen = () => {
    clearFeedback();
    try {
      downloadTextFile(`${fileBase}.fen`, `${fen}\n`, 'text/plain;charset=utf-8');
      setNotice(t('games.export.fenDownloaded'));
    } catch {
      setError(t('games.export.fenDownloadError'));
    }
  };

  const handleDownloadPgn = () => {
    clearFeedback();
    try {
      downloadTextFile(
        `${gameBase}.pgn`,
        pgn.endsWith('\n') ? pgn : `${pgn}\n`,
        'text/plain;charset=utf-8',
      );
      setNotice(t('games.export.pgnDownloaded'));
    } catch {
      setError(t('games.export.pgnDownloadError'));
    }
  };

  const handleDownloadPng = async () => {
    clearFeedback();
    setExportingPng(true);
    try {
      const blob = await boardPngBlob({ fen, orientation, lastMove, arrows });
      downloadBlob(`${fileBase}.png`, blob);
      setNotice(t('games.export.pngDownloaded'));
    } catch (exportError) {
      setError(pngErrorMessage(exportError, t('games.export.pngError')));
    } finally {
      setExportingPng(false);
    }
  };

  return (
    <div className={styles.export} role="group" aria-label={t('games.export.groupLabel')}>
      <button
        type="button"
        className={styles.toggle}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
      >
        <span className={styles.toggleCopy}>
          <span className={styles.label}>{t('games.export.label')}</span>
          <span className={styles.hint}>{t('games.export.hint')}</span>
        </span>
        <ChevronDownIcon className={cx(styles.chevron, open && styles.chevronOpen)} />
      </button>
      <div id={panelId} className={styles.panel} hidden={!open}>
        <div className={styles.actions}>
          <Button
            variant="secondary"
            size="sm"
            className={styles.action}
            disabled={exportingPng}
            onClick={() => void handleCopyFen()}
          >
            {t('games.export.copyFen')}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            className={styles.action}
            disabled={exportingPng}
            onClick={handleDownloadFen}
          >
            {t('games.export.downloadFen')}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            className={styles.action}
            disabled={exportingPng}
            onClick={() => void handleCopyPgn()}
          >
            {t('games.export.copyPgn')}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            className={styles.action}
            disabled={exportingPng}
            onClick={handleDownloadPgn}
          >
            {t('games.export.downloadPgn')}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            className={styles.action}
            loading={exportingPng}
            onClick={() => void handleDownloadPng()}
          >
            {t('games.export.downloadPng')}
          </Button>
        </div>
        <p className={cx(styles.status, error && styles.error)} role="status">
          {error ?? notice ?? t('games.export.defaultStatus')}
        </p>
      </div>
    </div>
  );
}
