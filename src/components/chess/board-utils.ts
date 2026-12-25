export type Orientation = 'white' | 'black';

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
