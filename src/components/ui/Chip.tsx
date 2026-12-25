import type { ReactNode } from 'react';
import { cx } from './cx';
import styles from './ui.module.css';

export type ChipTone = 'neutral' | 'green' | 'coral';

export interface ChipProps {
  tone?: ChipTone;
  className?: string;
  children: ReactNode;
}

const TONE_CLASS: Record<ChipTone, string | undefined> = {
  neutral: styles.chipNeutral,
  green: styles.chipGreen,
  coral: styles.chipCoral,
};

export function Chip({ tone = 'neutral', className, children }: ChipProps) {
  return <span className={cx(styles.chip, TONE_CLASS[tone], className)}>{children}</span>;
}
