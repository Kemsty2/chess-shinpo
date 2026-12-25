import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Board } from './Board';
import { arrowSvgGeometry, fenToSquares, orientSquares, squareCenter } from './board-utils';
import styles from './Board.module.css';

const LAST_MOVE_CLASS = styles.lastMove ?? 'lastMove';

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

function square(container: HTMLElement, name: string): HTMLElement {
  const element = container.querySelector<HTMLElement>(`[data-square="${name}"]`);
  if (!element) throw new Error(`Missing square ${name}`);
  return element;
}

describe('fenToSquares', () => {
  it('parses the starting position into 64 squares', () => {
    const squares = fenToSquares(START_FEN);
    expect(squares).toHaveLength(64);
    expect(squares[0]).toMatchObject({
      square: 'a8',
      dark: false,
      piece: { color: 'b', type: 'r' },
    });
    expect(squares.find((sq) => sq.square === 'a1')).toMatchObject({
      dark: true,
      piece: { color: 'w', type: 'r' },
    });
    expect(squares.find((sq) => sq.square === 'e8')).toMatchObject({
      dark: false,
      piece: { color: 'b', type: 'k' },
    });
    expect(squares.find((sq) => sq.square === 'e4')).toMatchObject({ piece: null });
    expect(squares.find((sq) => sq.square === 'h1')).toMatchObject({
      dark: false,
      piece: { color: 'w', type: 'r' },
    });
    expect(squares.find((sq) => sq.square === 'h8')).toMatchObject({
      dark: true,
      piece: { color: 'b', type: 'r' },
    });
  });

  it('pads incomplete FEN rows and ignores malformed characters', () => {
    const squares = fenToSquares('8/8/8/8/8/8/8/8 w - - 0 1');
    expect(squares).toHaveLength(64);
    expect(squares.every((sq) => sq.piece === null)).toBe(true);

    const partial = fenToSquares('Q7/8/8/8/8/8/8/8 w - - 0 1');
    expect(partial[0]?.piece).toEqual({ color: 'w', type: 'q' });

    const short = fenToSquares('9x/8');
    expect(short).toHaveLength(64);
    expect(short.every((sq) => sq.piece === null)).toBe(true);

    const clamping = fenToSquares('pppppppppp/8/8/8/8/8/8/8');
    expect(clamping).toHaveLength(64);
    expect(clamping.filter((sq) => sq.piece?.type === 'p')).toHaveLength(8);
  });
});

describe('orientSquares', () => {
  it('returns white perspective unchanged and rotates for black', () => {
    const squares = fenToSquares(START_FEN);
    expect(orientSquares(squares, 'white')).toBe(squares);
    const flipped = orientSquares(squares, 'black');
    expect(flipped[0]?.square).toBe('h1');
    expect(flipped[63]?.square).toBe('a8');
  });
});

describe('Board component', () => {
  it('renders pieces, coordinates, aria label and last-move highlight', () => {
    const { container } = render(
      <Board fen={START_FEN} ariaLabel="Starting position" lastMove={{ from: 'e2', to: 'e4' }} />,
    );

    expect(screen.getByRole('img', { name: 'Starting position' })).toBeInTheDocument();
    expect(square(container, 'e2')).toHaveTextContent('♟');
    expect(square(container, 'e2')).toHaveClass(LAST_MOVE_CLASS);
    expect(square(container, 'e4')).toHaveClass(LAST_MOVE_CLASS);
    expect(square(container, 'e7')).toHaveTextContent('♟');
    expect(square(container, 'e4')).toHaveClass(styles.light ?? 'light');
    expect(square(container, 'a8')).toHaveTextContent('8');
    expect(square(container, 'a1')).toHaveTextContent('a');
  });

  it('renders without last-move highlights and supports black orientation', () => {
    const { container, rerender } = render(<Board fen={START_FEN} />);
    expect(screen.getByRole('img', { name: 'Chess board' })).toBeInTheDocument();
    expect(square(container, 'e2')).not.toHaveClass(LAST_MOVE_CLASS);

    rerender(<Board fen={START_FEN} orientation="black" lastMove={null} />);
    const grid = container.querySelector('[role="img"] > div');
    expect(grid?.firstElementChild?.getAttribute('data-square')).toBe('h1');
    expect(grid?.lastElementChild?.getAttribute('data-square')).toBe('a8');
    expect(square(container, 'h1')).toHaveTextContent('1');
    expect(square(container, 'a8')).toHaveTextContent('a');
  });

  it('handles an empty FEN gracefully', () => {
    const { container } = render(<Board fen="8/8/8/8/8/8/8/8" className="extra" />);
    expect(container.querySelectorAll('[data-square]')).toHaveLength(64);
    expect(container.querySelector('.extra')).not.toBeNull();
  });

  it('renders best and mistake arrows in both orientations', () => {
    const { container, rerender } = render(
      <Board
        fen={START_FEN}
        arrows={[
          { from: 'e2', to: 'e4', tone: 'best' },
          { from: 'g1', to: 'f3', tone: 'mistake' },
        ]}
      />,
    );

    const arrows = container.querySelectorAll('[data-arrow]');
    expect(arrows).toHaveLength(2);
    expect(container.querySelector('[data-arrow="e2-e4"]')).toHaveAttribute('data-tone', 'best');
    expect(container.querySelector('[data-arrow="g1-f3"]')).toHaveAttribute('data-tone', 'mistake');
    expect(container.querySelector('[data-arrow="e2-e4"] line')).not.toBeNull();
    expect(container.querySelector('[data-arrow="e2-e4"] polygon')).not.toBeNull();

    rerender(
      <Board
        fen={START_FEN}
        orientation="black"
        arrows={[{ from: 'e2', to: 'e4', tone: 'best' }]}
      />,
    );
    expect(container.querySelectorAll('[data-arrow]')).toHaveLength(1);
  });

  it('ignores invalid or zero-length arrows', () => {
    const { container } = render(
      <Board
        fen={START_FEN}
        arrows={[
          { from: 'e2', to: 'e2', tone: 'best' },
          { from: 'z9', to: 'e4', tone: 'best' },
        ]}
      />,
    );
    expect(container.querySelectorAll('[data-arrow]')).toHaveLength(0);
    expect(container.querySelector('svg')).toBeNull();
  });
});

describe('board arrow geometry', () => {
  it('maps squares to oriented grid centres', () => {
    expect(squareCenter('a8', 'white')).toEqual({ x: 0.5, y: 0.5 });
    expect(squareCenter('h1', 'white')).toEqual({ x: 7.5, y: 7.5 });
    expect(squareCenter('a8', 'black')).toEqual({ x: 7.5, y: 7.5 });
    expect(squareCenter('h1', 'black')).toEqual({ x: 0.5, y: 0.5 });
    expect(squareCenter('e2', 'white')).toEqual({ x: 4.5, y: 6.5 });
    expect(squareCenter('bad')).toBeNull();
  });

  it('builds a shortened shaft and arrowhead, and rejects degenerate arrows', () => {
    const geometry = arrowSvgGeometry({ from: 'e2', to: 'e4' }, 'white');
    expect(geometry).not.toBeNull();
    if (!geometry) return;
    expect(geometry.line.y1).toBeLessThan(6.5);
    expect(geometry.line.y2).toBeLessThan(geometry.line.y1);
    expect(geometry.line.y2).toBeGreaterThan(4.5);
    expect(geometry.line.x1).toBe(4.5);
    expect(geometry.line.x2).toBe(4.5);
    expect(geometry.head.split(' ')).toHaveLength(3);

    expect(arrowSvgGeometry({ from: 'e2', to: 'e2' }, 'white')).toBeNull();
    expect(arrowSvgGeometry({ from: 'e2', to: 'bad' }, 'white')).toBeNull();
  });
});
