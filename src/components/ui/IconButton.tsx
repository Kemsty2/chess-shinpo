import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cx } from './cx';
import styles from './ui.module.css';

export type IconButtonVariant = 'outline' | 'soft' | 'coral';
export type IconButtonSize = 'md' | 'sm';

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  variant?: IconButtonVariant;
  size?: IconButtonSize;
  children: ReactNode;
}

const VARIANT_CLASS: Record<IconButtonVariant, string | undefined> = {
  outline: undefined,
  soft: styles.iconBtnSoft,
  coral: styles.iconBtnCoral,
};

export function IconButton({
  label,
  variant = 'outline',
  size = 'md',
  className,
  children,
  type = 'button',
  ...rest
}: IconButtonProps) {
  const classes = cx(
    styles.iconBtn,
    VARIANT_CLASS[variant],
    size === 'sm' && styles.iconBtnSm,
    className,
  );

  return (
    <button type={type} aria-label={label} title={label} className={classes} {...rest}>
      {children}
    </button>
  );
}
