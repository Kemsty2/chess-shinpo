export type Orientation = 'white' | 'black';

export const PIECE_GLYPHS: Record<string, string> = {
  p: '\u265F',
  n: '\u265E',
  b: '\u265D',
  r: '\u265C',
  q: '\u265B',
  k: '\u265A',
};

export interface BoardPiece {
  color: 'w' | 'b';
  type: string;
}

export interface BoardSquare {
  square: string;
  file: number;
  rank: number;
  dark: boolean;
  piece: BoardPiece | null;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;

function makeSquare(file: number, rank: number, piece: BoardPiece | null): BoardSquare {
  return {
    square: `${FILES[file]}${rank}`,
    file,
    rank,
    dark: (file + rank) % 2 === 1,
    piece,
  };
}

/** Parses the placement field of a FEN string into 64 squares, white perspective. */
export function fenToSquares(fen: string): BoardSquare[] {
  const placement = fen.trim().split(/\s+/)[0] ?? '';
  const rows = placement.split('/');
  const squares: BoardSquare[] = [];

  for (let rowIndex = 0; rowIndex < 8; rowIndex += 1) {
    const rank = 8 - rowIndex;
    const row = rows[rowIndex] ?? '8';
    let file = 0;

    for (const ch of row) {
      if (/\d/.test(ch)) {
        const empty = Number(ch);
        for (let i = 0; i < empty && file < 8; i += 1) {
          squares.push(makeSquare(file, rank, null));
          file += 1;
        }
      } else if (/[prnbqkPRNBQK]/.test(ch) && file < 8) {
        const isWhite = ch === ch.toUpperCase();
        squares.push(
          makeSquare(file, rank, { color: isWhite ? 'w' : 'b', type: ch.toLowerCase() }),
        );
        file += 1;
      }
    }

    while (file < 8) {
      squares.push(makeSquare(file, rank, null));
      file += 1;
    }
  }

  return squares;
}

export function orientSquares(squares: BoardSquare[], orientation: Orientation): BoardSquare[] {
  return orientation === 'white' ? squares : [...squares].reverse();
}

export interface BoardPoint {
  x: number;
  y: number;
}

export interface PieceMoveOffset {
  columnDelta: number;
  rowDelta: number;
}

function isMovedPiece(before: BoardPiece, after: BoardPiece): boolean {
  if (before.color !== after.color) return false;
  return before.type === after.type || before.type === 'p';
}

/**
 * Returns the offset (in squares) to slide the arriving piece from its
 * previous square, or null when the move cannot be animated (missing piece,
 * same position, backwards navigation past the move, etc.).
 */
export function moveAnimationOffset(
  previousFen: string,
  fen: string,
  move: { from: string; to: string },
  orientation: Orientation = 'white',
): PieceMoveOffset | null {
  if (previousFen === fen) return null;
  const previousSquares = fenToSquares(previousFen);
  const currentSquares = fenToSquares(fen);
  const movingFrom = previousSquares.find((square) => square.square === move.from)?.piece;
  const movingTo = currentSquares.find((square) => square.square === move.to)?.piece;
  if (!movingFrom || !movingTo || !isMovedPiece(movingFrom, movingTo)) return null;
  if (!SQUARE_PATTERN.test(move.from) || !SQUARE_PATTERN.test(move.to)) return null;
  const fileDelta = move.from.charCodeAt(0) - move.to.charCodeAt(0);
  const rankDelta = Number(move.from[1]) - Number(move.to[1]);
  const columnDelta = orientation === 'white' ? fileDelta : -fileDelta;
  const rowDelta = orientation === 'white' ? -rankDelta : rankDelta;
  if (columnDelta === 0 && rowDelta === 0) return null;
  return { columnDelta: columnDelta || 0, rowDelta: rowDelta || 0 };
}

const SQUARE_PATTERN = /^[a-h][1-8]$/;

/** Returns a square's centre in an 8x8 board coordinate system. */
export function squareCenter(
  square: string,
  orientation: Orientation = 'white',
): BoardPoint | null {
  if (!SQUARE_PATTERN.test(square)) return null;
  const file = square.charCodeAt(0) - 'a'.charCodeAt(0);
  const rank = Number(square[1]);
  return {
    x: (orientation === 'white' ? file : 7 - file) + 0.5,
    y: (orientation === 'white' ? 8 - rank : rank - 1) + 0.5,
  };
}

export interface ArrowGeometry {
  line: { x1: number; y1: number; x2: number; y2: number };
  head: string;
}

/** Builds a shortened arrow shaft and triangular head in board units. */
export function arrowSvgGeometry(
  arrow: { from: string; to: string },
  orientation: Orientation = 'white',
): ArrowGeometry | null {
  const from = squareCenter(arrow.from, orientation);
  const to = squareCenter(arrow.to, orientation);
  if (!from || !to) return null;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy);
  if (length < 0.001) return null;

  const ux = dx / length;
  const uy = dy / length;
  const startX = from.x + ux * 0.28;
  const startY = from.y + uy * 0.28;
  const tipX = to.x - ux * 0.18;
  const tipY = to.y - uy * 0.18;
  const baseX = tipX - ux * 0.42;
  const baseY = tipY - uy * 0.42;
  const perpX = -uy;
  const perpY = ux;
  const halfWidth = 0.22;

  const head = [
    `${tipX},${tipY}`,
    `${baseX + perpX * halfWidth},${baseY + perpY * halfWidth}`,
    `${baseX - perpX * halfWidth},${baseY - perpY * halfWidth}`,
  ].join(' ');

  return {
    line: { x1: startX, y1: startY, x2: baseX, y2: baseY },
    head,
  };
}
