import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Pagination } from './Pagination';
import { buildPaginationItems } from './pagination-utils';

describe('buildPaginationItems', () => {
  it('lists every page when there are seven or fewer', () => {
    expect(buildPaginationItems(1, 1)).toEqual([1]);
    expect(buildPaginationItems(3, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(buildPaginationItems(4, 7)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it('adds ellipses around the current page for large page counts', () => {
    expect(buildPaginationItems(1, 10)).toEqual([1, 2, 'ellipsis-end', 10]);
    expect(buildPaginationItems(2, 10)).toEqual([1, 2, 3, 'ellipsis-end', 10]);
    expect(buildPaginationItems(3, 10)).toEqual([1, 2, 3, 4, 'ellipsis-end', 10]);
    expect(buildPaginationItems(5, 10)).toEqual([1, 'ellipsis-start', 4, 5, 6, 'ellipsis-end', 10]);
    expect(buildPaginationItems(9, 10)).toEqual([1, 'ellipsis-start', 8, 9, 10]);
    expect(buildPaginationItems(10, 10)).toEqual([1, 'ellipsis-start', 9, 10]);
  });

  it('clamps invalid input', () => {
    expect(buildPaginationItems(0, 10)).toEqual(buildPaginationItems(1, 10));
    expect(buildPaginationItems(99, 10)).toEqual(buildPaginationItems(10, 10));
    expect(buildPaginationItems(Number.NaN, 10)).toEqual(buildPaginationItems(1, 10));
    expect(buildPaginationItems(2, Number.NaN)).toEqual([1]);
    expect(buildPaginationItems(2, 0)).toEqual([1]);
  });
});

describe('Pagination', () => {
  it('renders nothing when there is only one page', () => {
    const { container } = render(<Pagination page={1} totalPages={1} onPageChange={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  });

  it('marks the current page, disables edges and reports page changes', async () => {
    const user = userEvent.setup();
    const onPageChange = vi.fn();
    render(<Pagination page={1} totalPages={3} onPageChange={onPageChange} />);

    const nav = screen.getByRole('navigation', { name: 'Pagination' });
    expect(nav).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Previous page' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Next page' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Page 1' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByText('Page 1 of 3')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Next page' }));
    expect(onPageChange).toHaveBeenLastCalledWith(2);

    await user.click(screen.getByRole('button', { name: 'Page 3' }));
    expect(onPageChange).toHaveBeenLastCalledWith(3);
  });

  it('disables Next on the last page, clamps out-of-range pages and shows ellipses', async () => {
    const user = userEvent.setup();
    const onPageChange = vi.fn();
    const { rerender } = render(
      <Pagination
        page={99}
        totalPages={10}
        onPageChange={onPageChange}
        className="custom"
        label="Pages"
      />,
    );

    expect(screen.getByRole('navigation', { name: 'Pages' })).toHaveClass('custom');
    expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Page 10' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByText('Page 10 of 10')).toBeInTheDocument();
    expect(document.querySelectorAll('span[aria-hidden="true"]').length).toBeGreaterThan(0);

    await user.click(screen.getByRole('button', { name: 'Previous page' }));
    expect(onPageChange).toHaveBeenLastCalledWith(9);

    rerender(<Pagination page={5} totalPages={10} onPageChange={onPageChange} />);
    expect(screen.getByRole('button', { name: 'Page 5' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByText('Page 5 of 10')).toBeInTheDocument();
    expect(screen.getAllByText('…')).toHaveLength(2);

    rerender(<Pagination page={Number.NaN} totalPages={Number.NaN} onPageChange={onPageChange} />);
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  });
});
