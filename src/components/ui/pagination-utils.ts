export type PaginationItem = number | 'ellipsis-start' | 'ellipsis-end';

/**
 * Builds a compact list of page numbers with ellipses for large page counts.
 * The current page is clamped into [1, totalPages].
 */
export function buildPaginationItems(currentPage: number, totalPages: number): PaginationItem[] {
  const total = Number.isFinite(totalPages) ? Math.max(1, Math.floor(totalPages)) : 1;
  const current = Math.min(
    Math.max(1, Number.isFinite(currentPage) ? Math.floor(currentPage) : 1),
    total,
  );

  if (total <= 7) {
    return Array.from({ length: total }, (_, index) => index + 1);
  }

  const items: PaginationItem[] = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);

  if (start > 2) items.push('ellipsis-start');
  for (let page = start; page <= end; page += 1) items.push(page);
  if (end < total - 1) items.push('ellipsis-end');
  items.push(total);

  return items;
}
