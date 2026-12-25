import { cx } from '../ui/cx';
import { arrowSvgGeometry, fenToSquares, orientSquares, type Orientation } from './board-utils';
import styles from './Board.module.css';

export type BoardArrowTone = 'best' | 'mistake';

export interface BoardArrow {
  from: string;
  to: string;
  tone: BoardArrowTone;
}

export interface BoardProps {
  fen: string;
  orientation?: Orientation;
  lastMove?: { from: string; to: string } | null;
  arrows?: BoardArrow[];
  ariaLabel?: string;
  className?: string;
  interactive?: boolean;
  selectedSquare?: string | null;
  legalSquares?: string[];
  onSquareClick?: (square: string) => void;
}

const PIECE_GLYPHS: Record<string, string> = {
  p: '\u265F',
  n: '\u265E',
  b: '\u265D',
  r: '\u265C',
  q: '\u265B',
  k: '\u265A',
};

const PIECE_NAMES: Record<string, string> = {
  p: 'pawn',
  n: 'knight',
  b: 'bishop',
  r: 'rook',
  q: 'queen',
  k: 'king',
};

function squareAriaLabel(square: {
  square: string;
  piece: { color: 'w' | 'b'; type: string } | null;
}): string {
  if (!square.piece) return `${square.square}, empty`;
  const color = square.piece.color === 'w' ? 'white' : 'black';
  const piece = PIECE_NAMES[square.piece.type] ?? square.piece.type;
  return `${square.square}, ${color} ${piece}`;
}

export function Board({
  fen,
  orientation = 'white',
  lastMove = null,
  arrows = [],
  ariaLabel = 'Chess board',
  className,
  interactive = false,
  selectedSquare = null,
  legalSquares = [],
  onSquareClick,
}: BoardProps) {
  const squares = orientSquares(fenToSquares(fen), orientation);
  const arrowItems = arrows
    .map((arrow) => ({ arrow, geometry: arrowSvgGeometry(arrow, orientation) }))
    .filter((item) => item.geometry !== null);
  const legal = new Set(legalSquares);

  return (
    <div
      className={cx(styles.board, className)}
      role={interactive ? 'group' : 'img'}
      aria-label={ariaLabel}
    >
      <div className={styles.grid}>
        {squares.map((square, index) => {
          const column = index % 8;
          const row = Math.floor(index / 8);
          const isLast = Boolean(
            lastMove && (square.square === lastMove.from || square.square === lastMove.to),
          );
          const isSelected = selectedSquare === square.square;
          const isLegal = interactive && legal.has(square.square);
          const squareClass = cx(
            styles.square,
            square.dark ? styles.dark : styles.light,
            isLast && styles.lastMove,
            isSelected && styles.selected,
          );
          const contents = (
            <>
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
              {isLegal &&
                (square.piece ? (
                  <span className={styles.captureDot} data-capture-dot="true" aria-hidden="true" />
                ) : (
                  <span className={styles.moveDot} data-move-dot="true" aria-hidden="true" />
                ))}
            </>
          );

          if (interactive) {
            return (
              <button
                key={square.square}
                type="button"
                data-square={square.square}
                data-legal={isLegal ? 'true' : undefined}
                aria-label={squareAriaLabel(square)}
                aria-pressed={isSelected}
                className={cx(squareClass, styles.squareButton)}
                onClick={() => onSquareClick?.(square.square)}
              >
                {contents}
              </button>
            );
          }

          return (
            <div key={square.square} data-square={square.square} className={squareClass}>
              {contents}
            </div>
          );
        })}
      </div>
      {arrowItems.length > 0 && (
        <svg className={styles.arrowLayer} viewBox="0 0 8 8" aria-hidden="true" focusable="false">
          {arrowItems.map(({ arrow, geometry }) =>
            geometry ? (
              <g
                key={`${arrow.tone}-${arrow.from}-${arrow.to}`}
                data-arrow={`${arrow.from}-${arrow.to}`}
                data-tone={arrow.tone}
                className={arrow.tone === 'best' ? styles.arrowBest : styles.arrowMistake}
              >
                <line
                  className={styles.arrowShaft}
                  x1={geometry.line.x1}
                  y1={geometry.line.y1}
                  x2={geometry.line.x2}
                  y2={geometry.line.y2}
                />
                <polygon className={styles.arrowHead} points={geometry.head} />
              </g>
            ) : null,
          )}
        </svg>
      )}
    </div>
  );
}
