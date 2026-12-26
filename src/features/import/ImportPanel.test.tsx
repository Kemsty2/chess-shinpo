import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { ImportPanel } from './ImportPanel';

describe('ImportPanel', () => {
  it('shows accessible source tabs with chess.com active by default', async () => {
    const user = userEvent.setup();
    render(<ImportPanel profile={null} />);

    const tabs = screen.getAllByRole('tab');
    expect(tabs.map((tab) => tab.textContent)).toEqual(['Chess.com', 'Lichess', 'PGN file']);
    expect(screen.getByRole('tab', { name: 'Chess.com' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'Lichess' })).toHaveAttribute('aria-selected', 'false');
    expect(screen.getByLabelText('Chess.com username')).toBeVisible();
    expect(document.getElementById('import-panel-lichess')).toHaveAttribute('hidden');
    expect(document.getElementById('import-panel-pgn')).toHaveAttribute('hidden');

    await user.click(screen.getByRole('tab', { name: 'Lichess' }));
    expect(screen.getByRole('tab', { name: 'Lichess' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByLabelText('Lichess username')).toBeVisible();
    expect(document.getElementById('import-panel-chesscom')).toHaveAttribute('hidden');

    await user.click(screen.getByRole('tab', { name: 'PGN file' }));
    expect(screen.getByLabelText('Choose PGN file')).toBeInTheDocument();
    expect(screen.getByLabelText('Your username (optional)')).toBeVisible();
  });

  it('supports arrow, Home and End keyboard navigation between tabs', async () => {
    const user = userEvent.setup();
    render(<ImportPanel profile={null} />);

    const chesscomTab = screen.getByRole('tab', { name: 'Chess.com' });
    chesscomTab.focus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Lichess' })).toHaveFocus();
    expect(screen.getByRole('tab', { name: 'Lichess' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'Lichess' })).toHaveAttribute('tabindex', '0');

    await user.keyboard('{End}');
    expect(screen.getByRole('tab', { name: 'PGN file' })).toHaveFocus();
    expect(screen.getByRole('tab', { name: 'PGN file' })).toHaveAttribute('aria-selected', 'true');

    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Chess.com' })).toHaveFocus();
    await user.keyboard('{ArrowLeft}');
    expect(screen.getByRole('tab', { name: 'PGN file' })).toHaveFocus();
    await user.keyboard('{Home}');
    expect(screen.getByRole('tab', { name: 'Chess.com' })).toHaveFocus();
  });
});
