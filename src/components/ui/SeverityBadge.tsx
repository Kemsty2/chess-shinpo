import { cx } from './cx';
import styles from './ui.module.css';

export type Severity = 'inaccuracy' | 'mistake' | 'blunder' | 'best';

export interface SeverityBadgeProps {
  severity: Severity;
  /** Override the default label, e.g. "Missed capture". */
  label?: string;
  count?: number;
  className?: string;
}

const SEVERITY_META: Record<
  Severity,
  { label: string; symbol: string; className: string | undefined }
> = {
  inaccuracy: { label: 'Inaccuracy', symbol: '?', className: styles.sevInaccuracy },
  mistake: { label: 'Mistake', symbol: '?!', className: styles.sevMistake },
  blunder: { label: 'Blunder', symbol: '??', className: styles.sevBlunder },
  best: { label: 'Best move', symbol: '✓', className: styles.sevBest },
};

export function SeverityBadge({ severity, label, count, className }: SeverityBadgeProps) {
  const meta = SEVERITY_META[severity];

  return (
    <span className={cx(styles.sev, meta.className, className)}>
      <span className={styles.sevSym} aria-hidden="true">
        {meta.symbol}
      </span>
      <span>{label ?? meta.label}</span>
      {typeof count === 'number' && <span className={styles.sevCount}>{count}</span>}
    </span>
  );
}
