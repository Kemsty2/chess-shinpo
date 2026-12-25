import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Dialog } from './Dialog';

function Demo({ onClose = vi.fn() }: { onClose?: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open dialog
      </button>
      <Dialog
        open={open}
        title="Confirm action"
        onClose={() => {
          setOpen(false);
          onClose();
        }}
      >
        <p>Dialog body text</p>
        <div className="actions">
          <button type="button">Cancel</button>
          <button type="button">Confirm</button>
        </div>
      </Dialog>
    </>
  );
}

describe('Dialog', () => {
  it('does not render when closed', () => {
    render(<Demo />);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('opens as a modal dialog, focuses a control and restores focus on close', async () => {
    const user = userEvent.setup();
    render(<Demo />);
    const trigger = screen.getByRole('button', { name: 'Open dialog' });
    await user.click(trigger);

    const dialog = screen.getByRole('dialog', { name: 'Confirm action' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByText('Dialog body text')).toBeInTheDocument();
    expect(dialog.contains(document.activeElement)).toBe(true);

    await user.click(screen.getByRole('button', { name: 'Close dialog' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(trigger).toHaveFocus();
  });

  it('closes on Escape and returns focus to the trigger', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<Demo onClose={onClose} />);
    const trigger = screen.getByRole('button', { name: 'Open dialog' });
    await user.click(trigger);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(trigger).toHaveFocus();
  });

  it('traps Tab and Shift+Tab inside the dialog', async () => {
    const user = userEvent.setup();
    render(<Demo />);
    await user.click(screen.getByRole('button', { name: 'Open dialog' }));

    // Close button is the first focusable, Confirm the last.
    const close = screen.getByRole('button', { name: 'Close dialog' });
    const confirm = screen.getByRole('button', { name: 'Confirm' });
    expect(close).toHaveFocus();

    await user.tab();
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
    await user.tab();
    expect(confirm).toHaveFocus();
    await user.tab();
    expect(close).toHaveFocus();
    await user.tab({ shift: true });
    expect(confirm).toHaveFocus();
  });

  it('closes when the scrim is clicked but not when the panel is clicked', async () => {
    const user = userEvent.setup();
    render(<Demo />);
    await user.click(screen.getByRole('button', { name: 'Open dialog' }));

    await user.click(screen.getByText('Dialog body text'));
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    const scrim = document.querySelector<HTMLElement>('[data-dialog-scrim]');
    expect(scrim).not.toBeNull();
    await user.click(scrim!);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('wraps focus back inside if focus escapes the dialog', async () => {
    const user = userEvent.setup();
    render(
      <>
        <button type="button">Outside</button>
        <Demo />
      </>,
    );
    await user.click(screen.getByRole('button', { name: 'Open dialog' }));
    const outside = screen.getByRole('button', { name: 'Outside' });
    outside.focus();
    await user.tab();
    expect(screen.getByRole('dialog').contains(document.activeElement)).toBe(true);
  });
});
