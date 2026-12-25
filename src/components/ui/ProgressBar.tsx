import { cx } from './cx';
import styles from './ui.module.css';

export interface ProgressBarProps {
  /** Progress from 0 to 100; values outside the range are clamped. */
  value: number;
  tone?: 'green' | 'coral';
  label: string;
  className?: string;
}

export function ProgressBar({ value, tone = 'green', label, className }: ProgressBarProps) {
  const safe = Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 0;

  return (
    <div
      className={cx(styles.progress, className)}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(safe)}
    >
      <span
        className={cx(styles.progressFill, tone === 'coral' && styles.progressCoral)}
        style={{ width: `${safe}%` }}
      />
    </div>
  );
}
