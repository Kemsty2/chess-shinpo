import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { MOVE_CLASSIFICATION_SYMBOLS } from '../../features/analysis/classification';
import type { MoveClassification } from '../../features/analysis/types';
import { useI18n, type I18nValue, type TranslationKey } from '../../i18n';
import { cx } from '../ui/cx';
import {
  arrowSvgGeometry,
  fenToSquares,
  moveAnimationOffset,
  orientSquares,
  PIECE_GLYPHS,
  type Orientation,
} from './board-utils';
import styles from './Board.module.css';

export type BoardArrowTone = 'best' | 'mistake';

export interface BoardArrow {
  from: string;
  to: string;
  tone: BoardArrowTone;
}

export interface BoardClassificationMarker {
  square: string;
  classification: MoveClassification;
}

export interface BoardProps {
  fen: string;
  orientation?: Orientation;
  lastMove?: { from: string; to: string } | null;
  arrows?: BoardArrow[];
  classificationMarker?: BoardClassificationMarker | null;
  ariaLabel?: string;
  className?: string;
  interactive?: boolean;
  selectedSquare?: string | null;
  legalSquares?: string[];
  onSquareClick?: (square: string) => void;
  onSquareDrop?: (from: string, to: string) => void;
}

interface DragState {
  from: string;
  pointerId: number;
  startX: number;
  startY: number;
  active: boolean;
}

const DRAG_THRESHOLD_PX = 6;

const PIECE_NAME_KEYS: Record<string, TranslationKey> = {
  p: 'common.board.pieces.p',
  n: 'common.board.pieces.n',
  b: 'common.board.pieces.b',
  r: 'common.board.pieces.r',
  q: 'common.board.pieces.q',
  k: 'common.board.pieces.k',
};

const CLASSIFICATION_ICON_CLASS: Record<MoveClassification, string | undefined> = {
  brilliant: styles.iconBrilliant,
  great: styles.iconGreat,
  tricky: styles.iconTricky,
  best: styles.iconBest,
  excellent: styles.iconExcellent,
  good: styles.iconGood,
  book: styles.iconBook,
  inaccuracy: styles.iconInaccuracy,
  mistake: styles.iconMistake,
  miss: styles.iconMiss,
  blunder: styles.iconBlunder,
};

function squareAriaLabel(
  square: {
    square: string;
    piece: { color: 'w' | 'b'; type: string } | null;
  },
  t: I18nValue['t'],
): string {
  if (!square.piece) return t('common.board.empty', { square: square.square });
  const color = t(
    square.piece.color === 'w' ? 'common.board.colors.white' : 'common.board.colors.black',
  );
  const pieceKey = PIECE_NAME_KEYS[square.piece.type];
  const piece = pieceKey ? t(pieceKey) : square.piece.type;
  return t('common.board.piece', { square: square.square, color, piece });
}

export function Board({
  fen,
  orientation = 'white',
  lastMove = null,
  arrows = [],
  classificationMarker = null,
  ariaLabel,
  className,
  interactive = false,
  selectedSquare = null,
  legalSquares = [],
  onSquareClick,
  onSquareDrop,
}: BoardProps) {
  const { t } = useI18n();
  const resolvedAriaLabel = ariaLabel ?? t('common.board.defaultLabel');
  const squares = orientSquares(fenToSquares(fen), orientation);
  const arrowItems = arrows
    .map((arrow) => ({ arrow, geometry: arrowSvgGeometry(arrow, orientation) }))
    .filter((item) => item.geometry !== null);
  const legal = new Set(legalSquares);
  // Roving tabindex: one square is in the tab order, arrow keys move between
  // squares. Keeps keyboard users from tabbing through all 64 squares.
  const [rovingSquare, setRovingSquare] = useState<string | null>(null);
  const [draggingSquare, setDraggingSquare] = useState<string | null>(null);
  const squareRefs = useRef(new Map<string, HTMLButtonElement>());
  const dragRef = useRef<DragState | null>(null);
  const dragCleanupRef = useRef<(() => void) | null>(null);
  const suppressClickRef = useRef(false);

  useEffect(
    () => () => {
      dragCleanupRef.current?.();
    },
    [],
  );

  // Derive the slide animation from the previous position during render so
  // the arriving piece gets its animation on the very first committed frame.
  const [position, setPosition] = useState<{
    fen: string;
    animation: {
      key: string;
      square: string;
      columnDelta: number;
      rowDelta: number;
    } | null;
  }>({ fen, animation: null });
  if (position.fen !== fen) {
    const offset = lastMove ? moveAnimationOffset(position.fen, fen, lastMove, orientation) : null;
    setPosition({
      fen,
      animation:
        lastMove && offset
          ? {
              key: `${position.fen}:${fen}:${lastMove.to}`,
              square: lastMove.to,
              ...offset,
            }
          : null,
    });
  }
  const moveAnimation = position.fen === fen ? position.animation : null;
  const movingToSquare = moveAnimation?.square ?? null;
  const hasSquare = (name: string | null): name is string =>
    name !== null && squares.some((square) => square.square === name);
  const activeSquare = hasSquare(rovingSquare)
    ? rovingSquare
    : hasSquare(selectedSquare)
      ? selectedSquare
      : (squares[0]?.square ?? null);

  const handleSquareKeyDown = (event: KeyboardEvent<HTMLButtonElement>, squareName: string) => {
    const index = squares.findIndex((square) => square.square === squareName);
    if (index < 0) return;
    const row = Math.floor(index / 8);
    const column = index % 8;
    let nextRow = row;
    let nextColumn = column;
    switch (event.key) {
      case 'ArrowUp':
        nextRow = row - 1;
        break;
      case 'ArrowDown':
        nextRow = row + 1;
        break;
      case 'ArrowLeft':
        nextColumn = column - 1;
        break;
      case 'ArrowRight':
        nextColumn = column + 1;
        break;
      case 'Home':
        nextRow = 0;
        nextColumn = 0;
        break;
      case 'End':
        nextRow = 7;
        nextColumn = 7;
        break;
      default:
        return;
    }
    event.preventDefault();
    if (nextRow < 0 || nextRow > 7 || nextColumn < 0 || nextColumn > 7) return;
    const target = squares[nextRow * 8 + nextColumn];
    if (!target) return;
    setRovingSquare(target.square);
    squareRefs.current.get(target.square)?.focus();
  };

  const squareAtPoint = (clientX: number, clientY: number): string | null => {
    const element = document
      .elementFromPoint(clientX, clientY)
      ?.closest<HTMLElement>('[data-square]');
    return element?.dataset.square ?? null;
  };

  const finishDrag = (clientX: number, clientY: number, allowDrop: boolean) => {
    const drag = dragRef.current;
    dragRef.current = null;
    setDraggingSquare(null);
    if (!drag || !drag.active) return;
    // A completed drag still emits a click on the source square in most
    // browsers; swallow that click so it does not toggle the selection off.
    suppressClickRef.current = true;
    window.setTimeout(() => {
      suppressClickRef.current = false;
    }, 0);
    if (!allowDrop) return;
    const target = squareAtPoint(clientX, clientY);
    if (target && target !== drag.from) onSquareDrop?.(drag.from, target);
  };

  const handlePointerDown = (squareName: string, event: ReactPointerEvent<HTMLButtonElement>) => {
    if (!interactive || !onSquareDrop) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    dragCleanupRef.current?.();
    const pointerId = event.pointerId;
    dragRef.current = {
      from: squareName,
      pointerId,
      startX: event.clientX,
      startY: event.clientY,
      active: false,
    };

    // Listen on window instead of relying on pointer capture: this keeps the
    // drag alive when the pointer leaves the source square on any browser.
    let cleanup = () => {};
    const handleMove = (moveEvent: PointerEvent) => {
      if (moveEvent.pointerId !== pointerId) return;
      const drag = dragRef.current;
      if (!drag || drag.active) return;
      const distance = Math.hypot(moveEvent.clientX - drag.startX, moveEvent.clientY - drag.startY);
      if (distance < DRAG_THRESHOLD_PX) return;
      drag.active = true;
      setDraggingSquare(drag.from);
      onSquareClick?.(drag.from);
    };
    const handleUp = (upEvent: PointerEvent) => {
      if (upEvent.pointerId !== pointerId) return;
      cleanup();
      finishDrag(upEvent.clientX, upEvent.clientY, true);
    };
    const handleCancel = (cancelEvent: PointerEvent) => {
      if (cancelEvent.pointerId !== pointerId) return;
      cleanup();
      finishDrag(cancelEvent.clientX, cancelEvent.clientY, false);
    };
    cleanup = () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleCancel);
      if (dragCleanupRef.current === cleanup) dragCleanupRef.current = null;
    };
    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleCancel);
    dragCleanupRef.current = cleanup;
  };

  return (
    <div
      className={cx(styles.board, className)}
      role={interactive ? 'group' : 'img'}
      aria-label={resolvedAriaLabel}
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
          const classification =
            classificationMarker?.square === square.square
              ? classificationMarker.classification
              : null;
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
                  key={movingToSquare === square.square ? moveAnimation?.key : undefined}
                  aria-hidden="true"
                  className={cx(
                    styles.piece,
                    square.piece.color === 'w' ? styles.white : styles.black,
                    movingToSquare === square.square && styles.pieceMoving,
                  )}
                  style={
                    movingToSquare === square.square && moveAnimation
                      ? ({
                          '--move-x': moveAnimation.columnDelta,
                          '--move-y': moveAnimation.rowDelta,
                        } as CSSProperties)
                      : undefined
                  }
                >
                  {PIECE_GLYPHS[square.piece.type] ?? ''}
                </span>
              )}
              {classification && (
                <span
                  aria-hidden="true"
                  data-classification-icon={classification}
                  className={cx(
                    styles.classificationIcon,
                    CLASSIFICATION_ICON_CLASS[classification],
                  )}
                >
                  {MOVE_CLASSIFICATION_SYMBOLS[classification]}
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
                ref={(node) => {
                  if (node) squareRefs.current.set(square.square, node);
                  else squareRefs.current.delete(square.square);
                }}
                type="button"
                data-square={square.square}
                data-legal={isLegal ? 'true' : undefined}
                aria-label={squareAriaLabel(square, t)}
                aria-pressed={isSelected}
                data-dragging={draggingSquare === square.square ? 'true' : undefined}
                tabIndex={square.square === activeSquare ? 0 : -1}
                className={cx(
                  squareClass,
                  styles.squareButton,
                  draggingSquare === square.square && styles.dragging,
                )}
                onClick={() => {
                  if (suppressClickRef.current) {
                    suppressClickRef.current = false;
                    return;
                  }
                  onSquareClick?.(square.square);
                }}
                draggable={false}
                onDragStart={(event) => event.preventDefault()}
                onPointerDown={(event) => handlePointerDown(square.square, event)}
                onFocus={() => setRovingSquare(square.square)}
                onKeyDown={(event) => handleSquareKeyDown(event, square.square)}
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
