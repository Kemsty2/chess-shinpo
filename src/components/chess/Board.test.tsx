import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Board } from './Board';
import {
  arrowSvgGeometry,
  fenToSquares,
  moveAnimationOffset,
  orientSquares,
  squareCenter,
} from './board-utils';
import styles from './Board.module.css';

const LAST_MOVE_CLASS = styles.lastMove ?? 'lastMove';

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const AFTER_E4_FEN = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';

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

describe('moveAnimationOffset', () => {
  it('computes offsets for both board orientations', () => {
    expect(moveAnimationOffset(START_FEN, AFTER_E4_FEN, { from: 'e2', to: 'e4' })).toEqual({
      columnDelta: 0,
      rowDelta: 2,
    });
    expect(moveAnimationOffset(START_FEN, AFTER_E4_FEN, { from: 'e2', to: 'e4' }, 'black')).toEqual(
      { columnDelta: 0, rowDelta: -2 },
    );
  });

  it('returns null when a move cannot be animated', () => {
    expect(moveAnimationOffset(START_FEN, START_FEN, { from: 'e2', to: 'e4' })).toBeNull();
    expect(moveAnimationOffset(AFTER_E4_FEN, START_FEN, { from: 'e2', to: 'e4' })).toBeNull();
    expect(moveAnimationOffset(START_FEN, AFTER_E4_FEN, { from: 'd2', to: 'd4' })).toBeNull();
    expect(moveAnimationOffset(START_FEN, AFTER_E4_FEN, { from: 'e4', to: 'e4' })).toBeNull();
  });
});

describe('Board component', () => {
  it('slides the arriving piece from its previous square', () => {
    const pieceSelector = `.${styles.piece ?? 'piece'}`;
    const { container, rerender } = render(<Board fen={START_FEN} />);
    expect(container.querySelector(`[data-square="e2"] ${pieceSelector}`)).not.toHaveClass(
      styles.pieceMoving ?? 'pieceMoving',
    );

    rerender(<Board fen={AFTER_E4_FEN} lastMove={{ from: 'e2', to: 'e4' }} />);
    const movedPiece = container.querySelector<HTMLElement>(`[data-square="e4"] ${pieceSelector}`);
    expect(movedPiece).toHaveClass(styles.pieceMoving ?? 'pieceMoving');
    expect(movedPiece?.style.getPropertyValue('--move-x')).toBe('0');
    expect(movedPiece?.style.getPropertyValue('--move-y')).toBe('2');
    expect(container.querySelector(`[data-square="e2"] ${pieceSelector}`)).toBeNull();
  });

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

  it('renders a classification icon in the top-right of the marked square', () => {
    const { container, rerender } = render(
      <Board
        fen={START_FEN}
        classificationMarker={{ square: 'e2', classification: 'brilliant' }}
      />,
    );

    const icon = container.querySelector('[data-square="e2"] [data-classification-icon]');
    expect(icon).not.toBeNull();
    expect(icon).toHaveAttribute('data-classification-icon', 'brilliant');
    expect(icon).toHaveTextContent('!!');
    expect(icon).toHaveClass(styles.iconBrilliant ?? 'iconBrilliant');
    expect(icon).toHaveAttribute('aria-hidden', 'true');
    expect(container.querySelectorAll('[data-classification-icon]')).toHaveLength(1);

    rerender(
      <Board
        fen={START_FEN}
        orientation="black"
        classificationMarker={{ square: 'e2', classification: 'blunder' }}
      />,
    );
    const blunderIcon = container.querySelector(
      '[data-square="e2"] [data-classification-icon="blunder"]',
    );
    expect(blunderIcon).toHaveTextContent('??');
    expect(blunderIcon).toHaveClass(styles.iconBlunder ?? 'iconBlunder');
    expect(container.querySelectorAll('[data-classification-icon]')).toHaveLength(1);

    rerender(<Board fen={START_FEN} classificationMarker={null} />);
    expect(container.querySelector('[data-classification-icon]')).toBeNull();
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

  it('renders interactive squares with labels, selection and legal move hints', () => {
    const onSquareClick = vi.fn();
    const { container } = render(
      <Board
        fen={START_FEN}
        interactive
        selectedSquare="e2"
        legalSquares={['e3', 'e4', 'd4']}
        onSquareClick={onSquareClick}
      />,
    );

    expect(screen.getByRole('group', { name: 'Chess board' })).toBeInTheDocument();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();

    const e2 = screen.getByRole('button', { name: 'e2, white pawn' });
    expect(e2).toHaveAttribute('aria-pressed', 'true');
    expect(e2).toHaveAttribute('data-square', 'e2');
    fireEvent.click(e2);
    expect(onSquareClick).toHaveBeenCalledWith('e2');

    const e4 = screen.getByRole('button', { name: 'e4, empty' });
    expect(e4).toHaveAttribute('data-legal', 'true');
    expect(e4.querySelector('[data-move-dot]')).not.toBeNull();

    const d4 = screen.getByRole('button', { name: 'd4, empty' });
    expect(d4).toHaveAttribute('data-legal', 'true');
    fireEvent.click(d4);
    expect(onSquareClick).toHaveBeenCalledWith('d4');

    expect(screen.getByRole('button', { name: 'e7, black pawn' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'e1, white king' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'a8, black rook' })).not.toHaveAttribute(
      'data-legal',
    );

    expect(container.querySelectorAll('[data-legal]')).toHaveLength(3);
  });

  it('uses a roving tabindex and arrow keys to move between squares', () => {
    render(<Board fen={START_FEN} interactive onSquareClick={vi.fn()} />);

    const a8 = screen.getByRole('button', { name: 'a8, black rook' });
    const b8 = screen.getByRole('button', { name: 'b8, black knight' });
    const b7 = screen.getByRole('button', { name: 'b7, black pawn' });
    expect(a8).toHaveAttribute('tabindex', '0');
    expect(b8).toHaveAttribute('tabindex', '-1');

    a8.focus();
    fireEvent.keyDown(a8, { key: 'ArrowRight' });
    expect(b8).toHaveFocus();
    expect(b8).toHaveAttribute('tabindex', '0');
    expect(a8).toHaveAttribute('tabindex', '-1');

    fireEvent.keyDown(b8, { key: 'ArrowDown' });
    expect(b7).toHaveFocus();

    fireEvent.keyDown(b7, { key: 'ArrowUp' });
    expect(b8).toHaveFocus();

    fireEvent.keyDown(b8, { key: 'ArrowUp' });
    expect(b8).toHaveFocus();

    fireEvent.keyDown(b8, { key: 'End' });
    expect(screen.getByRole('button', { name: 'h1, white rook' })).toHaveFocus();
    fireEvent.keyDown(screen.getByRole('button', { name: 'h1, white rook' }), { key: 'Home' });
    expect(a8).toHaveFocus();
  });

  it('supports dragging a piece onto a destination square', () => {
    const onSquareClick = vi.fn();
    const onSquareDrop = vi.fn();
    render(
      <Board
        fen={START_FEN}
        interactive
        onSquareClick={onSquareClick}
        onSquareDrop={onSquareDrop}
      />,
    );

    const e2 = screen.getByRole('button', { name: 'e2, white pawn' });
    const e4 = screen.getByRole('button', { name: 'e4, empty' });
    const originalElementFromPoint = Object.getOwnPropertyDescriptor(document, 'elementFromPoint');
    Object.defineProperty(document, 'elementFromPoint', {
      configurable: true,
      value: vi.fn(() => e4),
    });

    fireEvent.pointerDown(e2, {
      pointerId: 1,
      pointerType: 'mouse',
      button: 0,
      clientX: 10,
      clientY: 10,
    });
    fireEvent.pointerMove(e2, { pointerId: 1, clientX: 10, clientY: 40 });
    expect(onSquareClick).toHaveBeenCalledWith('e2');
    expect(e2).toHaveAttribute('data-dragging', 'true');
    fireEvent.pointerUp(e2, { pointerId: 1, clientX: 10, clientY: 40 });
    expect(onSquareDrop).toHaveBeenCalledWith('e2', 'e4');
    expect(e2).not.toHaveAttribute('data-dragging');

    // The trailing click after a drag must not toggle the selection off.
    fireEvent.click(e2);
    expect(onSquareClick).toHaveBeenCalledTimes(1);
    if (originalElementFromPoint) {
      Object.defineProperty(document, 'elementFromPoint', originalElementFromPoint);
    } else {
      Reflect.deleteProperty(document, 'elementFromPoint');
    }
  });

  it('supports touch dragging between squares', () => {
    const onSquareClick = vi.fn();
    const onSquareDrop = vi.fn();
    render(
      <Board
        fen={START_FEN}
        interactive
        onSquareClick={onSquareClick}
        onSquareDrop={onSquareDrop}
      />,
    );

    const e2 = screen.getByRole('button', { name: 'e2, white pawn' });
    const e4 = screen.getByRole('button', { name: 'e4, empty' });
    const originalElementFromPoint = Object.getOwnPropertyDescriptor(document, 'elementFromPoint');
    Object.defineProperty(document, 'elementFromPoint', {
      configurable: true,
      value: vi.fn(() => e4),
    });

    fireEvent.pointerDown(e2, {
      pointerId: 3,
      pointerType: 'touch',
      clientX: 10,
      clientY: 10,
    });
    fireEvent.pointerMove(e2, { pointerId: 3, clientX: 10, clientY: 40 });
    fireEvent.pointerUp(e2, { pointerId: 3, clientX: 10, clientY: 40 });
    expect(onSquareClick).toHaveBeenCalledWith('e2');
    expect(onSquareDrop).toHaveBeenCalledWith('e2', 'e4');

    if (originalElementFromPoint) {
      Object.defineProperty(document, 'elementFromPoint', originalElementFromPoint);
    } else {
      Reflect.deleteProperty(document, 'elementFromPoint');
    }
  });

  it('keeps normal clicks working when the pointer does not drag', () => {
    const onSquareClick = vi.fn();
    const onSquareDrop = vi.fn();
    render(
      <Board
        fen={START_FEN}
        interactive
        onSquareClick={onSquareClick}
        onSquareDrop={onSquareDrop}
      />,
    );

    const e2 = screen.getByRole('button', { name: 'e2, white pawn' });
    fireEvent.pointerDown(e2, {
      pointerId: 2,
      pointerType: 'mouse',
      button: 0,
      clientX: 10,
      clientY: 10,
    });
    fireEvent.pointerUp(e2, { pointerId: 2, clientX: 11, clientY: 11 });
    fireEvent.click(e2);
    expect(onSquareClick).toHaveBeenCalledWith('e2');
    expect(onSquareDrop).not.toHaveBeenCalled();
  });

  it('marks capture destinations with a capture ring', () => {
    const { container } = render(
      <Board
        fen="4k3/8/8/8/8/8/4r3/4K3 w - - 0 1"
        interactive
        selectedSquare="e1"
        legalSquares={['e2']}
        onSquareClick={vi.fn()}
        orientation="black"
      />,
    );
    const e2 = screen.getByRole('button', { name: /^e2, / });
    expect(e2).toHaveAttribute('data-legal', 'true');
    expect(e2.querySelector('[data-capture-dot]')).not.toBeNull();
    expect(container.querySelector('[data-square="e1"]')).toHaveAttribute('aria-pressed', 'true');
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
