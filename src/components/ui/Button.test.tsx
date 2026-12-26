import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Button, type ButtonVariant } from './Button';
import { Card, type CardVariant } from './Card';
import { Chip, type ChipTone } from './Chip';
import { IconButton, type IconButtonVariant } from './IconButton';
import { Pill } from './Pill';
import { ProgressBar } from './ProgressBar';
import { SeverityBadge, type Severity } from './SeverityBadge';
import { EmptyState, ErrorState, Skeleton } from './Feedback';
import { PageHeader } from './PageHeader';
import { Logo, LogoMark } from '../brand/Logo';

describe('Button', () => {
  it('renders a button with default type and handles clicks', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Review game</Button>);

    const button = screen.getByRole('button', { name: 'Review game' });
    expect(button).toHaveAttribute('type', 'button');
    expect(button).toBeEnabled();
    expect(button).not.toHaveAttribute('aria-busy');

    await user.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it.each<ButtonVariant>(['primary', 'secondary', 'accent', 'dark', 'light', 'ghost', 'danger'])(
    'renders the %s variant',
    (variant) => {
      render(<Button variant={variant}>{variant}</Button>);
      expect(screen.getByRole('button', { name: variant })).toBeInTheDocument();
    },
  );

  it('supports size, custom type, icons and className', () => {
    render(
      <Button
        type="submit"
        size="sm"
        className="custom"
        iconLeft={<span data-testid="left" />}
        iconRight={<span data-testid="right" />}
      >
        Sync games
      </Button>,
    );

    const button = screen.getByRole('button', { name: 'Sync games' });
    expect(button).toHaveAttribute('type', 'submit');
    expect(button.className).toContain('custom');
    expect(button).toContainElement(screen.getByTestId('left'));
    expect(button).toContainElement(screen.getByTestId('right'));
  });

  it('shows a spinner, sets aria-busy and blocks clicks when loading', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(
      <Button loading onClick={onClick} iconRight={<span data-testid="right" />}>
        Analyzing
      </Button>,
    );

    const button = screen.getByRole('button', { name: 'Analyzing' });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByTestId('right')).not.toBeInTheDocument();

    await user.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });
});

describe('IconButton', () => {
  it('exposes its label, title and handles clicks', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(
      <IconButton label="Notifications" onClick={onClick}>
        <svg />
      </IconButton>,
    );

    const button = screen.getByRole('button', { name: 'Notifications' });
    expect(button).toHaveAttribute('title', 'Notifications');
    await user.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it.each<IconButtonVariant>(['outline', 'soft', 'coral'])(
    'renders the %s variant at both sizes',
    (variant) => {
      render(
        <>
          <IconButton label="Default" variant={variant}>
            <svg />
          </IconButton>
          <IconButton label="Small" variant={variant} size="sm">
            <svg />
          </IconButton>
        </>,
      );
      expect(screen.getByRole('button', { name: 'Default' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Small' })).toBeInTheDocument();
    },
  );
});

describe('SeverityBadge', () => {
  it.each<[Severity, string, string]>([
    ['brilliant', 'Brilliant', '!!'],
    ['great', 'Great', '!'],
    ['tricky', 'Tricky', '!?'],
    ['best', 'Best', '★'],
    ['excellent', 'Excellent', '+'],
    ['good', 'Good', '✓'],
    ['book', 'Book', 'B'],
    ['inaccuracy', 'Inaccuracy', '?'],
    ['mistake', 'Mistake', '?!'],
    ['miss', 'Miss', '×'],
    ['blunder', 'Blunder', '??'],
  ])('renders %s with label and symbol', (severity, label, symbol) => {
    render(<SeverityBadge severity={severity} />);
    const badge = screen.getByText(label).parentElement;
    expect(badge).toHaveTextContent(symbol);
    expect(badge).toHaveTextContent(label);
  });

  it('supports a custom label, count and className', () => {
    render(<SeverityBadge severity="blunder" label="Missed win" count={2} className="extra" />);
    const badge = screen.getByText('Missed win').parentElement;
    expect(badge).toHaveClass('extra');
    expect(badge).toHaveTextContent('2');
  });
});

describe('Card, Chip and Pill', () => {
  it.each<CardVariant>(['surface', 'ink', 'coral'])('renders the %s card variant', (variant) => {
    render(<Card variant={variant}>Card body</Card>);
    expect(screen.getByText('Card body')).toBeInTheDocument();
  });

  it.each<ChipTone>(['neutral', 'green', 'coral'])('renders the %s chip tone', (tone) => {
    render(<Chip tone={tone}>Chip</Chip>);
    expect(screen.getByText('Chip')).toBeInTheDocument();
  });

  it('renders an active pill and reports pressed state', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    const { rerender } = render(
      <Pill active icon={<span data-testid="icon" />} onClick={onClick}>
        Review
      </Pill>,
    );

    const pill = screen.getByRole('button', { name: 'Review' });
    expect(pill).toHaveAttribute('aria-pressed', 'true');
    expect(pill).toContainElement(screen.getByTestId('icon'));
    await user.click(pill);
    expect(onClick).toHaveBeenCalledTimes(1);

    rerender(<Pill onClick={onClick}>Review</Pill>);
    expect(screen.getByRole('button', { name: 'Review' })).toHaveAttribute('aria-pressed', 'false');
  });
});

describe('ProgressBar', () => {
  it('exposes progress values and clamps out-of-range input', () => {
    const { rerender } = render(<ProgressBar value={42} label="Build progress" />);
    const bar = screen.getByRole('progressbar', { name: 'Build progress' });
    expect(bar).toHaveAttribute('aria-valuenow', '42');
    expect(bar.firstElementChild).toHaveStyle({ width: '42%' });

    rerender(<ProgressBar value={150} tone="coral" label="Build progress" />);
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100');

    rerender(<ProgressBar value={-10} label="Build progress" />);
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0');

    rerender(<ProgressBar value={Number.NaN} label="Build progress" />);
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0');
  });
});

describe('Feedback and layout primitives', () => {
  it('renders a skeleton with custom width and height', () => {
    const { container } = render(<Skeleton width={120} height={20} />);
    const skeleton = container.firstElementChild as HTMLElement;
    expect(skeleton).toHaveAttribute('aria-hidden', 'true');
    expect(skeleton).toHaveStyle({ width: '120px', height: '20px' });
  });

  it('renders an empty state with icon and action', () => {
    render(
      <EmptyState
        title="No games yet"
        description="Sync your games."
        icon={<svg data-testid="icon" />}
        action={<button type="button">Sync</button>}
      />,
    );
    expect(screen.getByRole('heading', { level: 2, name: 'No games yet' })).toBeInTheDocument();
    expect(screen.getByText('Sync your games.')).toBeInTheDocument();
    expect(screen.getByTestId('icon')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sync' })).toBeInTheDocument();
  });

  it('renders an empty state without optional parts', () => {
    render(<EmptyState title="Nothing here" description="Use the navigation." />);
    expect(screen.getByRole('heading', { name: 'Nothing here' })).toBeInTheDocument();
  });

  it('renders an error state and calls onRetry', async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    render(<ErrorState description="Sync failed." onRetry={onRetry} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong');
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('renders optional page header content', () => {
    const { rerender } = render(
      <PageHeader overline="Chess study" title="Welcome" description="Description" />,
    );
    expect(screen.getByText('Chess study')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Welcome' })).toBeInTheDocument();
    expect(screen.getByText('Description')).toBeInTheDocument();

    rerender(<PageHeader title="Only title" />);
    expect(screen.queryByText('Chess study')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Only title' })).toBeInTheDocument();
  });

  it('renders the brand logo and mark at custom sizes', () => {
    const { container } = render(
      <>
        <Logo />
        <LogoMark size={48} />
      </>,
    );
    expect(screen.getByText('Chess Shinpo')).toBeInTheDocument();
    const mark = container.querySelector('[style*="48px"]');
    expect(mark).not.toBeNull();
  });
});
