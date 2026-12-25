import type { HTMLAttributes } from 'react';
import { cx } from './cx';
import styles from './ui.module.css';

export type CardVariant = 'surface' | 'ink' | 'coral';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  variant?: CardVariant;
}

const VARIANT_CLASS: Record<CardVariant, string | undefined> = {
  surface: styles.cardSurface,
  ink: styles.cardInk,
  coral: styles.cardCoral,
};

export function Card({ variant = 'surface', className, children, ...rest }: CardProps) {
  return (
    <div className={cx(styles.card, VARIANT_CLASS[variant], className)} {...rest}>
      {children}
    </div>
  );
}
