import { useId, type RefObject } from 'react';
import { cx } from '../../components/ui/cx';
import type { MoveEvalEntity } from '../../db/database';
import { useI18n } from '../../i18n';
import { MOVE_CLASSIFICATION_LABELS } from '../analysis/classification';
import type { MoveClassification } from '../analysis/types';
import { classificationMark, type SideToMove } from '../review/review';
import type { ParsedMove } from './pgn';
import styles from './GameViewer.module.css';

export interface MoveListProps {
  moves: ParsedMove[];
  moveEvalsByPly: ReadonlyMap<number, MoveEvalEntity>;
  currentPly: number;
  /** When set, classification marks are rendered only for this side's moves. */
  userColor?: SideToMove;
  onSelectPly: (ply: number) => void;
  listRef?: RefObject<HTMLDivElement | null>;
}

const MARK_CLASS: Record<MoveClassification, string | undefined> = {
  brilliant: styles.markBrilliant,
  great: styles.markGreat,
  tricky: styles.markTricky,
  best: styles.markBest,
  excellent: styles.markExcellent,
  good: styles.markGood,
  book: styles.markBook,
  inaccuracy: styles.markInaccuracy,
  mistake: styles.markMistake,
  miss: styles.markMiss,
  blunder: styles.markBlunder,
};

export function MoveList({
  moves,
  moveEvalsByPly,
  currentPly,
  userColor,
  onSelectPly,
  listRef,
}: MoveListProps) {
  const { t } = useI18n();
  const rows: Array<{ number: number; white: ParsedMove | null; black: ParsedMove | null }> = [];
  for (let index = 0; index < moves.length; index += 2) {
    rows.push({
      number: index / 2 + 1,
      white: moves[index] ?? null,
      black: moves[index + 1] ?? null,
    });
  }

  return (
    <div
      className={styles.moveList}
      ref={listRef}
      role="group"
      aria-label={t('games.moveList.label')}
    >
      {rows.length === 0 ? (
        <p className={styles.noMoves}>{t('games.moveList.noMoves')}</p>
      ) : (
        rows.map((row) => (
          <div key={row.number} className={styles.moveRow}>
            <span className={styles.moveNumber}>{row.number}.</span>
            {[row.white, row.black].map((move, index) =>
              move ? (
                <MoveButton
                  key={move.ply}
                  move={move}
                  row={moveEvalsByPly.get(move.ply)}
                  active={currentPly === move.ply}
                  markedColor={userColor}
                  onSelect={() => onSelectPly(move.ply)}
                />
              ) : (
                <span key={`empty-${index}`} className={styles.moveEmpty} />
              ),
            )}
          </div>
        ))
      )}
    </div>
  );
}

function MoveButton({
  move,
  row,
  active,
  markedColor,
  onSelect,
}: {
  move: ParsedMove;
  row: MoveEvalEntity | undefined;
  active: boolean;
  markedColor?: SideToMove;
  onSelect: () => void;
}) {
  useI18n();
  const descriptionId = useId();
  const mark =
    row && (markedColor === undefined || row.color === markedColor)
      ? classificationMark(row.classification)
      : '';
  return (
    <>
      <button
        type="button"
        className={cx(styles.moveButton, active && styles.moveButtonActive)}
        aria-current={active ? 'step' : undefined}
        aria-describedby={mark && row ? descriptionId : undefined}
        onClick={onSelect}
      >
        <span>{move.san}</span>
        {mark && row && (
          <span className={cx(styles.moveMark, MARK_CLASS[row.classification])} aria-hidden="true">
            {mark}
          </span>
        )}
      </button>
      {mark && row && (
        <span id={descriptionId} className="sr-only">
          {MOVE_CLASSIFICATION_LABELS[row.classification]}
        </span>
      )}
    </>
  );
}
