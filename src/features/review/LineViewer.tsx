import { Fragment, useMemo } from 'react';
import { cx } from '../../components/ui/cx';
import { useI18n } from '../../i18n';
import { buildBestLine, type LineMove } from './review';
import styles from './Review.module.css';

export interface LineViewerProps {
  fenBefore: string;
  line: string[];
  activeIndex?: number | null;
  onSelect?: (index: number, move: LineMove) => void;
  onClear?: () => void;
  clearLabel?: string;
}

export function LineViewer({
  fenBefore,
  line,
  activeIndex = null,
  onSelect,
  onClear,
  clearLabel,
}: LineViewerProps) {
  const { t } = useI18n();
  const moves = useMemo(() => buildBestLine(fenBefore, line), [fenBefore, line]);
  if (moves.length === 0) return null;

  const bestLineLabel = t('review.lineViewer.bestLine');

  return (
    <div className={styles.lineViewer} aria-label={bestLineLabel} role="group">
      <div className={styles.lineHead}>
        <span className={styles.lineLabel}>{bestLineLabel}</span>
        {activeIndex !== null && onClear && (
          <button type="button" className={styles.lineClear} onClick={onClear}>
            {clearLabel ?? t('review.back.backToGame')}
          </button>
        )}
      </div>
      <div className={styles.lineTokens}>
        {moves.map((move, index) => (
          <Fragment key={`${index}-${move.uci}`}>
            {(move.color === 'w' || index === 0) && (
              <span className={styles.lineNumber}>
                {move.moveNumber}
                {move.color === 'w' ? '.' : '...'}
              </span>
            )}
            <button
              type="button"
              className={cx(styles.lineMove, activeIndex === index && styles.lineMoveActive)}
              aria-pressed={activeIndex === index}
              onClick={() => onSelect?.(index, move)}
            >
              {move.san}
            </button>
          </Fragment>
        ))}
      </div>
    </div>
  );
}
