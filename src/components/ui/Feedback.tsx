import type { ReactNode } from 'react';
import { useI18n } from '../../i18n';
import { cx } from './cx';
import { AlertIcon } from './icons';
import { Button } from './Button';
import styles from './ui.module.css';

export interface SkeletonProps {
  width?: string | number;
  height?: number;
  className?: string;
}

export function Skeleton({ width = '100%', height = 12, className }: SkeletonProps) {
  return (
    <span
      className={cx(styles.skeleton, className)}
      style={{ display: 'block', width, height }}
      aria-hidden="true"
    />
  );
}

export interface EmptyStateProps {
  title: string;
  description: string;
  icon?: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({ title, description, icon, action, className }: EmptyStateProps) {
  return (
    <div className={cx(styles.emptyState, className)}>
      {icon && (
        <span className={styles.emptyIcon} aria-hidden="true">
          {icon}
        </span>
      )}
      <h2 className={styles.emptyTitle}>{title}</h2>
      <p className={styles.emptyDescription}>{description}</p>
      {action && <div className={styles.emptyAction}>{action}</div>}
    </div>
  );
}

export interface ErrorStateProps {
  title?: string;
  description: string;
  retryLabel?: string;
  onRetry: () => void;
  className?: string;
}

export function ErrorState({
  title,
  description,
  retryLabel,
  onRetry,
  className,
}: ErrorStateProps) {
  const { t } = useI18n();
  return (
    <div className={cx(styles.errorState, className)} role="alert">
      <span className={cx(styles.emptyIcon, styles.errorIcon)} aria-hidden="true">
        <AlertIcon />
      </span>
      <h2 className={styles.emptyTitle}>{title ?? t('common.feedback.somethingWentWrong')}</h2>
      <p className={styles.emptyDescription}>{description}</p>
      <div className={styles.emptyAction}>
        <Button variant="secondary" size="sm" onClick={onRetry}>
          {retryLabel ?? t('common.feedback.retry')}
        </Button>
      </div>
    </div>
  );
}
