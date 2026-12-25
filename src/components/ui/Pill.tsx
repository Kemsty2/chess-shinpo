import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cx } from './cx';
import styles from './ui.module.css';

export interface PillProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean;
  icon?: ReactNode;
}

export function Pill({
  active = false,
  icon,
  className,
  children,
  type = 'button',
  ...rest
}: PillProps) {
  return (
    <button
      type={type}
      aria-pressed={active}
      className={cx(styles.pill, active && styles.pillActive, className)}
      {...rest}
    >
      {icon}
      {children}
    </button>
  );
}
