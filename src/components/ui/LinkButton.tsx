import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { Link, useInRouterContext } from 'react-router-dom';
import type { ButtonSize, ButtonVariant } from './Button';
import { cx } from './cx';
import styles from './ui.module.css';

export interface LinkButtonProps extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> {
  to: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  iconLeft?: ReactNode;
  iconRight?: ReactNode;
}

/**
 * Anchor styled like Button. Uses SPA navigation inside a Router and a plain
 * link fallback when rendered outside one (for isolated component tests).
 */
export function LinkButton({
  to,
  variant = 'primary',
  size = 'md',
  iconLeft,
  iconRight,
  className,
  children,
  ...rest
}: LinkButtonProps) {
  const inRouter = useInRouterContext();
  const classes = cx(styles.btn, styles[variant], size === 'sm' && styles.btnSm, className);
  const content = (
    <>
      {iconLeft}
      <span className={styles.btnLabel}>{children}</span>
      {iconRight}
    </>
  );

  if (inRouter) {
    return (
      <Link to={to} className={classes} {...rest}>
        {content}
      </Link>
    );
  }
  return (
    <a href={to} className={classes} {...rest}>
      {content}
    </a>
  );
}
