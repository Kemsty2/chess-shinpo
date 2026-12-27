import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { TrendChart } from './TrendChart';
import type { AccuracyTrendPoint } from './stats';

const POINTS: AccuracyTrendPoint[] = [
  {
    gameId: 'g1',
    completedAt: Date.UTC(2026, 11, 20),
    accuracy: 72.5,
    opponent: 'rival',
    outcome: 'win',
  },
  {
    gameId: 'g2',
    completedAt: Date.UTC(2026, 11, 22),
    accuracy: 88,
    opponent: 'other',
    outcome: 'draw',
  },
];

describe('TrendChart', () => {
  it('renders axis labels, point tooltips and the current point label', () => {
    const { container } = render(<TrendChart points={POINTS} />);
    const chart = screen.getByRole('img', { name: 'Accuracy trend across 2 games' });
    expect(chart).toHaveTextContent('100%');
    expect(chart).toHaveTextContent('50%');
    expect(chart).toHaveTextContent('0%');
    expect(chart).toHaveTextContent('88.0%');
    const titles = Array.from(container.querySelectorAll('circle title')).map(
      (node) => node.textContent ?? '',
    );
    expect(titles).toHaveLength(2);
    expect(titles[0]).toContain('72.5%');
    expect(titles[1]).toContain('88.0%');
    expect(screen.getByRole('table', { name: 'Accuracy by game' })).toBeInTheDocument();
  });
});
