import {
  MOVE_CLASSIFICATION_LABELS,
  MOVE_CLASSIFICATION_SYMBOLS,
} from '../../features/analysis/classification';
import type { MoveClassification } from '../../features/analysis/types';
import { cx } from './cx';
import styles from './ui.module.css';

export type Severity = MoveClassification;

export interface SeverityBadgeProps {
  severity: Severity;
  /** Override the default label, e.g. "Missed capture". */
  label?: string;
  count?: number;
  className?: string;
}

const SEVERITY_CLASS: Record<Severity, string | undefined> = {
  brilliant: styles.sevBrilliant,
  great: styles.sevGreat,
  tricky: styles.sevTricky,
  best: styles.sevBest,
  excellent: styles.sevExcellent,
  good: styles.sevGood,
  book: styles.sevBook,
  inaccuracy: styles.sevInaccuracy,
  mistake: styles.sevMistake,
  miss: styles.sevMiss,
  blunder: styles.sevBlunder,
};

export function SeverityBadge({ severity, label, count, className }: SeverityBadgeProps) {
  return (
    <span className={cx(styles.sev, SEVERITY_CLASS[severity], className)}>
      <span className={styles.sevSym} aria-hidden="true">
        {MOVE_CLASSIFICATION_SYMBOLS[severity]}
      </span>
      <span>{label ?? MOVE_CLASSIFICATION_LABELS[severity]}</span>
      {typeof count === 'number' && <span className={styles.sevCount}>{count}</span>}
    </span>
  );
}
