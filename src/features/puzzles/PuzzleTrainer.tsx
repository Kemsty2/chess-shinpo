import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Board, type BoardArrow } from '../../components/chess/Board';
import { Button } from '../../components/ui/Button';
import { Chip } from '../../components/ui/Chip';
import { ProgressBar } from '../../components/ui/ProgressBar';
import type { PuzzleEntity, PuzzleReviewResult } from '../../db/database';
import { parseUciMove } from '../analysis/uci';
import { formatMoveLabel } from '../review/review';
import {
  explainPuzzle,
  findPuzzleMove,
  isCorrectPuzzleMove,
  legalDestinations,
  puzzleBestLineSan,
  puzzlePrompt,
  type PuzzleMove,
} from './answer';
import { THEME_LABELS } from './types';
import styles from './Puzzles.module.css';

export interface PuzzleTrainerProps {
  puzzle: PuzzleEntity;
  index: number;
  total: number;
  sourceLabel?: string;
  sourceHref?: string;
  onReview: (result: PuzzleReviewResult) => Promise<void>;
  onNext: () => void;
}

interface AnswerState {
  correct: boolean;
  moveUci: string | null;
}

export function PuzzleTrainer({
  puzzle,
  index,
  total,
  sourceLabel,
  sourceHref,
  onReview,
  onNext,
}: PuzzleTrainerProps) {
  const [selected, setSelected] = useState<string | null>(null);
  const [answer, setAnswer] = useState<AnswerState | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const promptRef = useRef<HTMLHeadingElement>(null);
  const feedbackHeadingRef = useRef<HTMLHeadingElement>(null);

  // When the session advances to a new puzzle (the trainer remounts with the
  // new puzzle's id and a higher index), move focus to its prompt instead of
  // letting it fall back to the document body when the Next button unmounts.
  useEffect(() => {
    if (index > 0) promptRef.current?.focus();
  }, [index]);

  // After answering, the board becomes non-interactive; move focus to the
  // feedback heading so keyboard and screen-reader users land on the result.
  useEffect(() => {
    if (answer) feedbackHeadingRef.current?.focus();
  }, [answer]);

  const bestLabel = formatMoveLabel({
    color: puzzle.sideToMove,
    moveNumber: puzzle.moveNumber,
    san: puzzle.bestMoveSan,
  });
  const playedLabel = formatMoveLabel({
    color: puzzle.sideToMove,
    moveNumber: puzzle.moveNumber,
    san: puzzle.playedMoveSan,
  });

  const legalSquares = useMemo(
    () => (selected ? legalDestinations(puzzle.fen, selected) : []),
    [puzzle.fen, selected],
  );

  const bestLine = useMemo(() => (answer ? puzzleBestLineSan(puzzle) : []), [answer, puzzle]);

  const arrows = useMemo<BoardArrow[]>(() => {
    if (!answer) return [];
    const list: BoardArrow[] = [];
    const best = parseUciMove(puzzle.bestMove);
    if (best) list.push({ from: best.from, to: best.to, tone: 'best' });
    if (answer.moveUci && answer.moveUci !== puzzle.bestMove) {
      const played = parseUciMove(answer.moveUci);
      if (played) list.push({ from: played.from, to: played.to, tone: 'mistake' });
    }
    return list;
  }, [answer, puzzle.bestMove]);

  const persist = async (result: PuzzleReviewResult): Promise<void> => {
    setSaving(true);
    setSaveError(null);
    try {
      await onReview(result);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Could not save this review.');
    } finally {
      setSaving(false);
    }
  };

  const submitMove = (move: PuzzleMove | null) => {
    if (answer) return;
    const correct = move !== null && isCorrectPuzzleMove(puzzle, move.uci);
    setAnswer({ correct, moveUci: move?.uci ?? null });
    setSelected(null);
    void persist(correct ? 'solved' : 'failed');
  };

  const handleSquareClick = (square: string) => {
    if (answer) return;
    if (selected === square) {
      setSelected(null);
      return;
    }
    if (selected && legalSquares.includes(square)) {
      const move = findPuzzleMove(puzzle.fen, selected, square);
      if (move) {
        submitMove(move);
        return;
      }
    }
    const canSelect = legalDestinations(puzzle.fen, square).length > 0;
    setSelected(canSelect ? square : null);
  };

  const progressValue = ((index + (answer ? 1 : 0)) / Math.max(1, total)) * 100;
  const orientation = puzzle.sideToMove === 'b' ? 'black' : 'white';

  let feedbackTitle = '';
  if (answer) {
    if (answer.correct) feedbackTitle = 'Correct';
    else if (answer.moveUci) feedbackTitle = `Not quite — best was ${bestLabel}`;
    else feedbackTitle = `Best move: ${bestLabel}`;
  }

  return (
    <section className={styles.trainer} aria-label="Puzzle trainer">
      <div className={styles.trainerHead}>
        <div className={styles.trainerTitle}>
          <span className={styles.kicker}>Due review</span>
          <h2 ref={promptRef} tabIndex={-1} className={styles.prompt}>
            {puzzlePrompt(puzzle)}
          </h2>
          <p className={styles.promptHint}>Find the best move.</p>
          {sourceLabel && (
            <p className={styles.source}>
              {sourceHref ? <Link to={sourceHref}>{sourceLabel}</Link> : sourceLabel}
            </p>
          )}
        </div>
        <div className={styles.trainerMeta}>
          <Chip>{THEME_LABELS[puzzle.theme]}</Chip>
          <span className={styles.counter}>
            Puzzle {index + 1} of {total}
          </span>
        </div>
      </div>

      <ProgressBar value={progressValue} tone="coral" label="Puzzle session progress" />

      <div className={styles.boardFrame}>
        <Board
          fen={puzzle.fen}
          orientation={orientation}
          arrows={arrows}
          interactive={!answer}
          selectedSquare={selected}
          legalSquares={legalSquares}
          onSquareClick={handleSquareClick}
          ariaLabel={answer ? 'Puzzle board with solution arrows' : 'Puzzle board'}
        />
      </div>

      {!answer && (
        <div className={styles.trainerActions}>
          <p className={styles.boardHint}>Tap a piece, then a highlighted square.</p>
          <Button variant="secondary" size="sm" onClick={() => submitMove(null)}>
            Show best move
          </Button>
        </div>
      )}

      {answer && (
        <div className={styles.feedback} role="status">
          <h3 ref={feedbackHeadingRef} tabIndex={-1} className={styles.feedbackTitle}>
            {feedbackTitle}
          </h3>
          {answer.moveUci && !answer.correct && <p>You played {playedLabel}.</p>}
          <p className={styles.explanation}>{explainPuzzle(puzzle)}</p>
          {bestLine.length > 1 && (
            <p className={styles.bestLine}>Best line: {bestLine.join(' ')}</p>
          )}
          {saveError && (
            <div className={styles.saveError} role="alert">
              <p>Could not save this review. Your progress was not recorded.</p>
              <Button
                variant="secondary"
                size="sm"
                loading={saving}
                onClick={() => void persist(answer.correct ? 'solved' : 'failed')}
              >
                Retry save
              </Button>
            </div>
          )}
          {!saveError && (
            <div className={styles.feedbackActions}>
              <Button variant="accent" loading={saving} onClick={onNext}>
                {index + 1 >= total ? 'See results' : 'Next puzzle'}
              </Button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
