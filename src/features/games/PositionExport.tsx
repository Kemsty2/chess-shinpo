import { useId, useState } from 'react';
import type { BoardArrow } from '../../components/chess/Board';
import type { Orientation } from '../../components/chess/board-utils';
import { Button } from '../../components/ui/Button';
import { cx } from '../../components/ui/cx';
import { ChevronDownIcon } from '../../components/ui/icons';
import { downloadBlob, downloadTextFile } from '../../lib/download';
import { boardPngBlob } from './boardExport';
import styles from './PositionExport.module.css';

const FEN_COPY_ERROR = 'Could not copy FEN. Use Download FEN instead.';
const FEN_DOWNLOAD_ERROR = 'Could not download FEN. Use Copy FEN instead.';
const PGN_COPY_ERROR = 'Could not copy PGN. Use Download PGN instead.';
const PGN_DOWNLOAD_ERROR = 'Could not download PGN. Use Copy PGN instead.';

function pngErrorMessage(error: unknown): string {
  return error instanceof Error && error.message ? error.message : 'Could not export PNG.';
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

  const handleCopyFen = () => copyText(fen, 'FEN copied to clipboard.', FEN_COPY_ERROR);
  const handleCopyPgn = () => copyText(pgn, 'PGN copied to clipboard.', PGN_COPY_ERROR);

  const handleDownloadFen = () => {
    clearFeedback();
    try {
      downloadTextFile(`${fileBase}.fen`, `${fen}\n`, 'text/plain;charset=utf-8');
      setNotice('FEN downloaded.');
    } catch {
      setError(FEN_DOWNLOAD_ERROR);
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
      setNotice('PGN downloaded.');
    } catch {
      setError(PGN_DOWNLOAD_ERROR);
    }
  };

  const handleDownloadPng = async () => {
    clearFeedback();
    setExportingPng(true);
    try {
      const blob = await boardPngBlob({ fen, orientation, lastMove, arrows });
      downloadBlob(`${fileBase}.png`, blob);
      setNotice('PNG downloaded.');
    } catch (exportError) {
      setError(pngErrorMessage(exportError));
    } finally {
      setExportingPng(false);
    }
  };

  return (
    <div className={styles.export} role="group" aria-label="Export game">
      <button
        type="button"
        className={styles.toggle}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
      >
        <span className={styles.toggleCopy}>
          <span className={styles.label}>Export</span>
          <span className={styles.hint}>FEN, PGN or board PNG</span>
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
            Copy FEN
          </Button>
          <Button
            variant="secondary"
            size="sm"
            className={styles.action}
            disabled={exportingPng}
            onClick={handleDownloadFen}
          >
            Download FEN
          </Button>
          <Button
            variant="secondary"
            size="sm"
            className={styles.action}
            disabled={exportingPng}
            onClick={() => void handleCopyPgn()}
          >
            Copy PGN
          </Button>
          <Button
            variant="secondary"
            size="sm"
            className={styles.action}
            disabled={exportingPng}
            onClick={handleDownloadPgn}
          >
            Download PGN
          </Button>
          <Button
            variant="secondary"
            size="sm"
            className={styles.action}
            loading={exportingPng}
            onClick={() => void handleDownloadPng()}
          >
            Download PNG
          </Button>
        </div>
        <p className={cx(styles.status, error && styles.error)} role="status">
          {error ??
            notice ??
            'Copy or download the current position as FEN/PNG, or the full game as PGN.'}
        </p>
      </div>
    </div>
  );
}
