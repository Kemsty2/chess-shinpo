import { cx } from './cx';
import { IconButton } from './IconButton';
import { ChevronLeftIcon, ChevronRightIcon } from './icons';
import { buildPaginationItems } from './pagination-utils';
import styles from './Pagination.module.css';

export interface PaginationProps {
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  className?: string;
  label?: string;
}

export function Pagination({
  page,
  totalPages,
  onPageChange,
  className,
  label = 'Pagination',
}: PaginationProps) {
  const total = Number.isFinite(totalPages) ? Math.max(1, Math.floor(totalPages)) : 1;
  if (total <= 1) return null;

  const current = Math.min(Math.max(1, Number.isFinite(page) ? Math.floor(page) : 1), total);
  const items = buildPaginationItems(current, total);

  return (
    <nav className={cx(styles.pagination, className)} aria-label={label}>
      <IconButton
        label="Previous page"
        size="sm"
        disabled={current === 1}
        onClick={() => onPageChange(current - 1)}
      >
        <ChevronLeftIcon />
      </IconButton>

      <div className={styles.pages}>
        {items.map((item) =>
          typeof item === 'number' ? (
            <button
              key={item}
              type="button"
              className={cx(styles.pageButton, item === current && styles.pageButtonCurrent)}
              aria-label={`Page ${item}`}
              aria-current={item === current ? 'page' : undefined}
              onClick={() => onPageChange(item)}
            >
              {item}
            </button>
          ) : (
            <span key={item} className={styles.ellipsis} aria-hidden="true">
              …
            </span>
          ),
        )}
      </div>

      <IconButton
        label="Next page"
        size="sm"
        disabled={current === total}
        onClick={() => onPageChange(current + 1)}
      >
        <ChevronRightIcon />
      </IconButton>

      <span className={styles.summary} aria-live="polite">
        Page {current} of {total}
      </span>
    </nav>
  );
}
