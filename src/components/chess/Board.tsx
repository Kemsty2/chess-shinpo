import { cx } from '../ui/cx';
import { fenToSquares, orientSquares, type Orientation } from './board-utils';
import styles from './Board.module.css';

export interface BoardProps {
  fen: string;
  orientation?: Orientation;
  lastMove?: { from: string; to: string } | null;
  ariaLabel?: string;
  className?: string;
}

const PIECE_GLYPHS: Record<string, string> = {
  p: '\u265F',
  n: '\u265E',
  b: '\u265D',
  r: '\u265C',
  q: '\u265B',
  k: '\u265A',
};

export function Board({
  fen,
  orientation = 'white',
  lastMove = null,
  ariaLabel = 'Chess board',
  className,
}: BoardProps) {
  const squares = orientSquares(fenToSquares(fen), orientation);

  return (
    <div className={cx(styles.board, className)} role="img" aria-label={ariaLabel}>
      <div className={styles.grid}>
        {squares.map((square, index) => {
          const column = index % 8;
          const row = Math.floor(index / 8);
          const isLast = Boolean(
            lastMove && (square.square === lastMove.from || square.square === lastMove.to),
          );

          return (
            <div
              key={square.square}
              data-square={square.square}
              className={cx(
                styles.square,
                square.dark ? styles.dark : styles.light,
                isLast && styles.lastMove,
              )}
            >
              {square.piece && (
                <span
                  aria-hidden="true"
                  className={cx(
                    styles.piece,
                    square.piece.color === 'w' ? styles.white : styles.black,
                  )}
                >
                  {PIECE_GLYPHS[square.piece.type] ?? ''}
                </span>
              )}
              {column === 0 && (
                <span className={cx(styles.coord, styles.rank)} aria-hidden="true">
                  {square.rank}
                </span>
              )}
              {row === 7 && (
                <span className={cx(styles.coord, styles.file)} aria-hidden="true">
                  {square.square[0]}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
