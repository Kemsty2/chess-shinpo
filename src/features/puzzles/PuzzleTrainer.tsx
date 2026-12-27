import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Link } from 'react-router-dom';
import { Board, type BoardArrow } from '../../components/chess/Board';
import { Button } from '../../components/ui/Button';
import { Chip } from '../../components/ui/Chip';
import { cx } from '../../components/ui/cx';
import { IconButton } from '../../components/ui/IconButton';
import { LinkButton } from '../../components/ui/LinkButton';
import { ChevronLeftIcon, ChevronRightIcon, PlayIcon } from '../../components/ui/icons';
import { ProgressBar } from '../../components/ui/ProgressBar';
import type { GameEntity, PuzzleEntity, PuzzleReviewResult } from '../../db/database';
import { useI18n } from '../../i18n';
import { buildAnalysisHref } from '../analysis/live/liveParams';
import { parseUciMove } from '../analysis/uci';
import { formatMoveLabel } from '../review/review';
import {
  explainPuzzle,
  findPuzzleMove,
  legalDestinations,
  puzzleBestLineSan,
  puzzlePreviousMove,
  puzzlePrompt,
  puzzleSolutionMoves,
  type PuzzleMove,
} from './answer';
import { THEME_LABELS } from './types';
import styles from './Puzzles.module.css';

export interface PuzzleTimelineEntry {
  fen: string;
  lastMove: { from: string; to: string } | null;
  label: string;
}

export interface PuzzleAnswerState {
  correct: boolean;
  moveUci: string | null;
  /** Moves actually played on the puzzle board (intro, user, opponent). */
  timeline?: PuzzleTimelineEntry[];
}

export interface PuzzleTrainerProps {
  puzzle: PuzzleEntity;
  index: number;
  total: number;
  sourceLabel?: string;
  sourceHref?: string;
  /** Source game, used to simulate the move before the puzzle position. */
  game?: GameEntity | null;
  /** Answer restored from the session when navigating back to an answered puzzle. */
  initialAnswer?: PuzzleAnswerState | null;
  /** Focus the prompt on mount, used after navigating between puzzles. */
  autoFocus?: boolean;
  onAnswer?: (answer: PuzzleAnswerState) => void;
  onReview: (result: PuzzleReviewResult) => Promise<void>;
  onNext: () => void;
  onPrevious?: () => void;
}

type Phase = 'solving' | 'wrong' | 'success' | 'revealed';

type FeedbackState =
  | { type: 'wrong'; moveLabel: string }
  | { type: 'success'; firstTry: boolean }
  | { type: 'revealed'; bestLabel: string };

const INTRO_MOVE_MS = 900;
const SOLUTION_STEP_MS = INTRO_MOVE_MS;

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

export function PuzzleTrainer({
  puzzle,
  index,
  total,
  sourceLabel,
  sourceHref,
  game = null,
  initialAnswer = null,
  autoFocus = false,
  onAnswer,
  onReview,
  onNext,
  onPrevious,
}: PuzzleTrainerProps) {
  const { t } = useI18n();
  const bestLabel = formatMoveLabel({
    color: puzzle.sideToMove,
    moveNumber: puzzle.moveNumber,
    san: puzzle.bestMoveSan,
  });
  const solutionMoves = useMemo(() => puzzleSolutionMoves(puzzle), [puzzle]);
  const solverMoveTotal = Math.max(1, Math.ceil(solutionMoves.length / 2));
  const multiStep = puzzle.origin === 'generated' && solutionMoves.length > 1;
  const previousMove = useMemo(() => puzzlePreviousMove(puzzle, game), [puzzle, game]);
  const baseTimeline = useMemo<PuzzleTimelineEntry[]>(() => {
    if (previousMove) {
      return [
        {
          fen: previousMove.fenBefore,
          lastMove: null,
          label: t('puzzles.trainer.startingPosition'),
        },
        {
          fen: puzzle.fen,
          lastMove: { from: previousMove.from, to: previousMove.to },
          label: previousMove.label,
        },
      ];
    }
    return [{ fen: puzzle.fen, lastMove: null, label: t('puzzles.trainer.startingPosition') }];
  }, [previousMove, puzzle.fen, t]);
  const restoredTimeline =
    initialAnswer?.timeline && initialAnswer.timeline.length > 0 ? initialAnswer.timeline : null;
  const initialTimeline = restoredTimeline ?? baseTimeline;

  const [selected, setSelected] = useState<string | null>(null);
  const [timeline, setTimeline] = useState<PuzzleTimelineEntry[]>(initialTimeline);
  const [expectedStep, setExpectedStep] = useState(0);
  const [lastReplyLabel, setLastReplyLabel] = useState<string | null>(null);
  const [viewIndex, setViewIndex] = useState(() =>
    initialAnswer ? initialTimeline.length - 1 : previousMove ? initialTimeline.length - 1 : 0,
  );
  const [introDone, setIntroDone] = useState(
    () => Boolean(initialAnswer) || !previousMove || prefersReducedMotion(),
  );
  const [phase, setPhase] = useState<Phase>(() =>
    initialAnswer ? (initialAnswer.correct ? 'success' : 'revealed') : 'solving',
  );
  const [recordedOutcome, setRecordedOutcome] = useState<'solved' | 'failed' | null>(() =>
    initialAnswer ? (initialAnswer.correct ? 'solved' : 'failed') : null,
  );
  const [feedback, setFeedback] = useState<FeedbackState | null>(() => {
    if (!initialAnswer) return null;
    return initialAnswer.correct
      ? { type: 'success', firstTry: true }
      : { type: 'revealed', bestLabel };
  });
  const [wrongDisplay, setWrongDisplay] = useState<{
    fen: string;
    lastMove: { from: string; to: string };
  } | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [solutionPlayback, setSolutionPlayback] = useState<{ targetIndex: number } | null>(null);
  const promptRef = useRef<HTMLHeadingElement>(null);
  const feedbackRef = useRef<HTMLHeadingElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const previousPhaseRef = useRef<Phase>(phase);

  // The session remounts the trainer for each puzzle; restore focus to the
  // prompt after navigation instead of dropping it on the document body.
  useEffect(() => {
    if (index > 0 || autoFocus) promptRef.current?.focus();
  }, [index, autoFocus]);

  // Simulate the opponent's previous move before the puzzle becomes solvable.
  useEffect(() => {
    if (introDone || !previousMove) return;
    const timer = window.setTimeout(
      () => setIntroDone(true),
      prefersReducedMotion() ? 0 : INTRO_MOVE_MS,
    );
    return () => window.clearTimeout(timer);
  }, [introDone, previousMove]);

  // Play a revealed solution move by move, then stop on its final position.
  useEffect(() => {
    if (!solutionPlayback || phase !== 'revealed') return;
    if (viewIndex >= solutionPlayback.targetIndex) return;
    const timer = window.setTimeout(() => {
      const nextIndex = Math.min(solutionPlayback.targetIndex, viewIndex + 1);
      setViewIndex(nextIndex);
      if (nextIndex >= solutionPlayback.targetIndex) {
        setSolutionPlayback(null);
      }
    }, SOLUTION_STEP_MS);
    return () => window.clearTimeout(timer);
  }, [solutionPlayback, phase, viewIndex]);

  // Move keyboard focus to the visible result after the board stops being
  // interactive, so focus never falls back to the document body.
  useEffect(() => {
    if (previousPhaseRef.current === phase) return;
    previousPhaseRef.current = phase;
    if (phase === 'wrong' || phase === 'success' || phase === 'revealed') {
      feedbackRef.current?.focus();
    }
  }, [phase]);

  const introPlaying = Boolean(previousMove && !introDone);
  const currentEntry =
    timeline[Math.min(viewIndex, timeline.length - 1)] ??
    timeline[timeline.length - 1] ??
    baseTimeline[baseTimeline.length - 1];
  const displayFen =
    introPlaying && previousMove
      ? previousMove.fenBefore
      : phase === 'wrong' && wrongDisplay
        ? wrongDisplay.fen
        : (currentEntry?.fen ?? puzzle.fen);
  const displayLastMove = introPlaying
    ? null
    : phase === 'wrong' && wrongDisplay
      ? wrongDisplay.lastMove
      : (currentEntry?.lastMove ?? null);
  const currentLabel =
    !currentEntry || currentEntry.lastMove === null
      ? t('puzzles.trainer.startingPosition')
      : currentEntry.label;
  const viewingLatest = viewIndex === timeline.length - 1;
  const completed = phase === 'success' || phase === 'revealed' || recordedOutcome === 'failed';
  const canInteract = !introPlaying && phase === 'solving' && viewingLatest;
  const navigationLocked = saving || Boolean(saveError);
  const moveNavLocked = phase === 'wrong' || navigationLocked;

  const legalSquares = useMemo(
    () => (selected ? legalDestinations(displayFen, selected) : []),
    [displayFen, selected],
  );

  const arrows = useMemo<BoardArrow[]>(() => {
    if (phase !== 'revealed' || !viewingLatest) return [];
    const best = parseUciMove(puzzle.bestMove);
    return best ? [{ from: best.from, to: best.to, tone: 'best' }] : [];
  }, [phase, viewingLatest, puzzle.bestMove]);

  const persist = async (result: PuzzleReviewResult): Promise<void> => {
    setSaving(true);
    setSaveError(null);
    try {
      await onReview(result);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : t('puzzles.errors.saveReview'));
    } finally {
      setSaving(false);
    }
  };

  const submitMove = (move: PuzzleMove) => {
    if (!canInteract) return;
    const expectedLineMove = solutionMoves[expectedStep];
    const expectedUci = expectedLineMove?.uci ?? puzzle.bestMove;
    const correct = move.uci === expectedUci;
    const moveLabel = formatMoveLabel(
      puzzle.origin === 'generated' && expectedLineMove
        ? {
            color: expectedLineMove.color,
            moveNumber: expectedLineMove.moveNumber,
            san: expectedLineMove.san,
          }
        : {
            color: puzzle.sideToMove,
            moveNumber: puzzle.moveNumber,
            san: move.san,
          },
    );
    setSelected(null);
    setWrongDisplay(null);

    if (correct) {
      const reply = solutionMoves[expectedStep + 1];
      const nextTimeline: PuzzleTimelineEntry[] = [
        ...timeline.slice(0, viewIndex + 1),
        {
          fen: move.fenAfter,
          lastMove: { from: move.from, to: move.to },
          label: moveLabel,
        },
      ];
      if (reply) {
        nextTimeline.push({
          fen: reply.fenAfter,
          lastMove: { from: reply.from, to: reply.to },
          label: formatMoveLabel({
            color: reply.color,
            moveNumber: reply.moveNumber,
            san: reply.san,
          }),
        });
      }
      setTimeline(nextTimeline);
      setViewIndex(nextTimeline.length - 1);
      const nextStep = expectedStep + (reply ? 2 : 1);
      const solved = nextStep >= solutionMoves.length;
      setExpectedStep(nextStep);
      if (!solved) {
        setLastReplyLabel(
          reply
            ? formatMoveLabel({
                color: reply.color,
                moveNumber: reply.moveNumber,
                san: reply.san,
              })
            : null,
        );
        return;
      }
      setLastReplyLabel(null);
      const firstTry = recordedOutcome === null;
      setFeedback({ type: 'success', firstTry });
      setPhase('success');
      if (firstTry) {
        setRecordedOutcome('solved');
        onAnswer?.({ correct: true, moveUci: move.uci, timeline: nextTimeline });
        void persist('solved');
      }
      return;
    }

    // Show the attempted move on the board before snapping back to retry.
    setFeedback({ type: 'wrong', moveLabel });
    setWrongDisplay({
      fen: move.fenAfter,
      lastMove: { from: move.from, to: move.to },
    });
    setPhase('wrong');
  };

  const handleSquareClick = (square: string) => {
    if (!canInteract) return;
    if (selected === square) {
      setSelected(null);
      return;
    }
    if (selected && legalSquares.includes(square)) {
      const move = findPuzzleMove(displayFen, selected, square);
      if (move) {
        submitMove(move);
        return;
      }
    }
    const canSelect = legalDestinations(displayFen, square).length > 0;
    setSelected(canSelect ? square : null);
  };

  const handleDrop = (from: string, to: string) => {
    if (!canInteract || from === to) return;
    const move = findPuzzleMove(displayFen, from, to);
    if (move) {
      submitMove(move);
      return;
    }
    const canSelect = legalDestinations(displayFen, from).length > 0;
    setSelected(canSelect ? from : null);
  };

  const goToMove = (nextIndex: number) => {
    const lastIndex = timeline.length - 1;
    setSolutionPlayback(null);
    setSelected(null);
    setViewIndex(Math.max(0, Math.min(lastIndex, nextIndex)));
  };

  const handleMoveNavKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (moveNavLocked) return;
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      goToMove(viewIndex - 1);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      goToMove(viewIndex + 1);
    }
  };

  const retryPuzzle = () => {
    setSolutionPlayback(null);
    if (phase === 'revealed') {
      setTimeline(baseTimeline);
      setExpectedStep(0);
      setLastReplyLabel(null);
      setViewIndex(baseTimeline.length - 1);
    }
    setIntroDone(true);
    setPhase('solving');
    setFeedback(null);
    setSelected(null);
    setWrongDisplay(null);
    setSaveError(null);
    promptRef.current?.focus({ preventScroll: true });
    const board = boardRef.current;
    if (board && typeof board.scrollIntoView === 'function') {
      const reduceMotion =
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      board.scrollIntoView({
        behavior: reduceMotion ? 'auto' : 'smooth',
        block: 'center',
      });
    }
  };

  const replayIntro = () => {
    if (!previousMove || phase !== 'solving') return;
    setSelected(null);
    setWrongDisplay(null);
    setFeedback(null);
    setTimeline(baseTimeline);
    setViewIndex(baseTimeline.length - 1);
    setIntroDone(false);
  };

  const revealSolution = () => {
    if (introPlaying || phase === 'success' || phase === 'revealed') return;
    const remaining = solutionMoves.slice(Math.min(expectedStep, solutionMoves.length));
    const solutionEntries: PuzzleTimelineEntry[] = remaining.map((lineMove) => ({
      fen: lineMove.fenAfter,
      lastMove: { from: lineMove.from, to: lineMove.to },
      label: formatMoveLabel({
        color: lineMove.color,
        moveNumber: lineMove.moveNumber,
        san: lineMove.san,
      }),
    }));
    const nextTimeline =
      solutionEntries.length > 0 ? [...timeline, ...solutionEntries] : baseTimeline;
    const firstSolutionMove = solutionMoves[0];
    const firstSolutionIndex = nextTimeline.length - solutionEntries.length;
    const lastIndex = nextTimeline.length - 1;
    setTimeline(nextTimeline);
    setExpectedStep(solutionMoves.length);
    setLastReplyLabel(null);
    setSelected(null);
    setWrongDisplay(null);
    setFeedback({ type: 'revealed', bestLabel });
    setPhase('revealed');
    if (solutionEntries.length <= 1 || prefersReducedMotion()) {
      setSolutionPlayback(null);
      setViewIndex(lastIndex);
    } else {
      setViewIndex(Math.max(0, firstSolutionIndex));
      setSolutionPlayback({ targetIndex: lastIndex });
    }
    if (recordedOutcome === null) {
      setRecordedOutcome('failed');
      onAnswer?.({
        correct: false,
        moveUci: firstSolutionMove?.uci ?? null,
        timeline: nextTimeline,
      });
      void persist('failed');
    }
  };

  const progressValue = ((index + (completed ? 1 : 0)) / Math.max(1, total)) * 100;
  const orientation = puzzle.sideToMove === 'b' ? 'black' : 'white';
  const analysisHref = buildAnalysisHref({
    fen: displayFen,
    orientation,
    from: 'puzzle',
  });
  const isLast = index + 1 >= total;
  const promptTitle = introPlaying
    ? t('puzzles.trainer.watchPrevious')
    : phase === 'success'
      ? t('puzzles.trainer.puzzleSolved')
      : phase === 'revealed'
        ? t('puzzles.trainer.solutionRevealed')
        : puzzlePrompt(puzzle);
  const solverStepNumber = Math.min(
    solverMoveTotal,
    Math.floor(Math.min(expectedStep, solutionMoves.length - 1) / 2) + 1,
  );
  const solvingHint = multiStep
    ? lastReplyLabel
      ? t('puzzles.trainer.afterOpponentHint', {
          move: lastReplyLabel,
          current: solverStepNumber,
          total: solverMoveTotal,
        })
      : t('puzzles.trainer.findBestMultiHint', {
          current: solverStepNumber,
          total: solverMoveTotal,
        })
    : t('puzzles.trainer.findBestHint');
  const promptHint = introPlaying
    ? previousMove
      ? t('puzzles.trainer.opponentPlays', { move: previousMove.label })
      : t('puzzles.trainer.watchPreviousHint')
    : phase === 'wrong'
      ? t('puzzles.trainer.wrongHint')
      : phase === 'success'
        ? feedback?.type === 'success' && !feedback.firstTry
          ? t('puzzles.trainer.goodRecoveryHint')
          : t('puzzles.trainer.foundBestHint')
        : phase === 'revealed'
          ? t('puzzles.trainer.reviewBestHint')
          : solvingHint;
  const boardLabel = introPlaying
    ? t('puzzles.trainer.boardBeforePrevious')
    : phase === 'wrong'
      ? t('puzzles.trainer.boardAfterMove')
      : phase === 'revealed' && viewingLatest
        ? t('puzzles.trainer.boardSolutionArrows')
        : currentLabel === t('puzzles.trainer.startingPosition')
          ? t('puzzles.trainer.boardDefault')
          : t('puzzles.trainer.boardAt', { label: currentLabel });

  const canReveal = !introPlaying && !saveError && (phase === 'solving' || phase === 'wrong');
  const showRetry =
    !introPlaying && !saveError && (feedback?.type === 'wrong' || phase === 'revealed');
  const showNext = !saveError && (phase === 'success' || phase === 'revealed');
  const showPreviousPuzzle = Boolean(onPrevious) && index > 0;
  const showActions = showRetry || canReveal || showNext;
  const legalMoveAnnouncement =
    selected && legalSquares.length > 0
      ? t('puzzles.trainer.legalMoves', { moves: legalSquares.join(', ') })
      : '';
  const bestLineSan = puzzleBestLineSan(puzzle);
  const bestLineText =
    bestLineSan.length > 1 ? t('puzzles.trainer.bestLine', { line: bestLineSan.join(' ') }) : null;

  let feedbackTitle = '';
  let feedbackBody = '';
  let feedbackDetail: string | null = null;
  let feedbackTone: string | undefined;
  if (phase === 'wrong' && feedback?.type === 'wrong') {
    feedbackTitle = t('puzzles.trainer.feedbackWrongTitle');
    feedbackBody = t('puzzles.trainer.feedbackWrongBody', { move: feedback.moveLabel });
    feedbackDetail = t('puzzles.trainer.feedbackWrongDetail');
    feedbackTone = styles.feedbackWrong;
  } else if (phase === 'success' && feedback?.type === 'success') {
    feedbackTitle = feedback.firstTry
      ? t('puzzles.trainer.feedbackCorrectTitle')
      : t('puzzles.trainer.feedbackRetryTitle');
    feedbackBody = feedback.firstTry
      ? explainPuzzle(puzzle)
      : t('puzzles.trainer.feedbackRetryBody', { explanation: explainPuzzle(puzzle) });
    feedbackDetail = bestLineText;
    feedbackTone = styles.feedbackSuccess;
  } else if (phase === 'revealed') {
    feedbackTitle = t('puzzles.trainer.feedbackRevealedTitle', { move: bestLabel });
    feedbackBody = explainPuzzle(puzzle);
    feedbackDetail = bestLineText;
    feedbackTone = styles.feedbackRevealed;
  }
  const showFeedback = Boolean(feedbackTitle);

  const statusMessage = introPlaying
    ? previousMove
      ? t('puzzles.trainer.watchOpponentStatus', { move: previousMove.label })
      : t('puzzles.trainer.watchPreviousHint')
    : phase === 'wrong' && feedback?.type === 'wrong'
      ? t('puzzles.trainer.incorrectStatus', { move: feedback.moveLabel })
      : phase === 'success' && feedback?.type === 'success'
        ? feedback.firstTry
          ? t('puzzles.trainer.correctStatus')
          : t('puzzles.trainer.retryStatus')
        : phase === 'revealed'
          ? t('puzzles.trainer.feedbackRevealedTitle', { move: bestLabel })
          : t('puzzles.trainer.promptStatus', { title: promptTitle, hint: promptHint });

  return (
    <section
      className={cx(styles.trainer, showFeedback && styles.trainerHasFeedback)}
      aria-label={t('puzzles.trainer.label')}
    >
      <span className="sr-only" role="status">
        {statusMessage}
      </span>
      <span className="sr-only" aria-live="polite">
        {legalMoveAnnouncement}
      </span>
      <div className={styles.trainerHead}>
        <div className={styles.trainerTitle}>
          <div className={styles.trainerTopline}>
            <span className={styles.kicker}>{t('puzzles.trainer.dueReview')}</span>
            <Chip>{THEME_LABELS[puzzle.theme]}</Chip>
            {puzzle.origin === 'generated' && (
              <Chip tone="coral">{t('puzzles.trainer.aiGenerated')}</Chip>
            )}
            <span className={styles.counter}>
              {t('puzzles.trainer.counter', { current: index + 1, total })}
            </span>
          </div>
          <h2 ref={promptRef} tabIndex={-1} className={styles.prompt}>
            {promptTitle}
          </h2>
          <p className={styles.promptHint}>{promptHint}</p>
        </div>
      </div>

      <ProgressBar
        className={styles.trainerProgress}
        value={progressValue}
        tone="coral"
        label={t('puzzles.trainer.progressLabel')}
      />

      <div ref={boardRef} className={styles.boardFrame}>
        <Board
          fen={displayFen}
          orientation={orientation}
          lastMove={displayLastMove}
          arrows={arrows}
          interactive={canInteract}
          selectedSquare={selected}
          legalSquares={legalSquares}
          onSquareClick={handleSquareClick}
          onSquareDrop={handleDrop}
          ariaLabel={boardLabel}
        />
      </div>

      {showFeedback && (
        <div className={cx(styles.feedback, feedbackTone)}>
          <h3 ref={feedbackRef} tabIndex={-1} className={styles.feedbackTitle}>
            {feedbackTitle}
          </h3>
          <p className={styles.explanation}>{feedbackBody}</p>
          {feedbackDetail && <p className={styles.feedbackDetail}>{feedbackDetail}</p>}
        </div>
      )}

      <div className={styles.trainerSide}>
        {showActions && (
          <div
            className={styles.primaryActions}
            role="group"
            aria-label={t('puzzles.trainer.actionsLabel')}
          >
            {showRetry && (
              <Button
                variant="secondary"
                size="md"
                disabled={navigationLocked}
                onClick={retryPuzzle}
              >
                {t('puzzles.trainer.retryPuzzle')}
              </Button>
            )}
            {canReveal && (
              <Button variant="secondary" size="md" onClick={revealSolution}>
                {t('puzzles.trainer.showSolution')}
              </Button>
            )}
            {showNext && (
              <Button variant="accent" size="md" loading={saving} onClick={onNext}>
                {isLast ? t('puzzles.trainer.seeResults') : t('puzzles.trainer.nextPuzzle')}
              </Button>
            )}
          </div>
        )}

        {!introPlaying && (
          <div
            className={styles.solutionNav}
            role="group"
            aria-label={t('puzzles.trainer.movesLabel')}
            onKeyDown={handleMoveNavKeyDown}
          >
            <div className={styles.solutionControls}>
              <IconButton
                label={t('puzzles.trainer.previousMove')}
                variant="soft"
                disabled={viewIndex === 0 || moveNavLocked}
                onClick={() => goToMove(viewIndex - 1)}
              >
                <ChevronLeftIcon />
              </IconButton>
              <span className={styles.solutionLabel} aria-live="polite">
                {currentLabel}
              </span>
              <IconButton
                label={t('puzzles.trainer.nextMove')}
                variant="soft"
                disabled={viewIndex >= timeline.length - 1 || moveNavLocked}
                onClick={() => goToMove(viewIndex + 1)}
              >
                <ChevronRightIcon />
              </IconButton>
              {previousMove && phase === 'solving' && (
                <IconButton
                  label={t('puzzles.trainer.replayPreviousMove')}
                  variant="soft"
                  onClick={replayIntro}
                >
                  <PlayIcon />
                </IconButton>
              )}
            </div>
          </div>
        )}

        {!introPlaying && sourceLabel && (
          <div className={styles.sessionContext}>
            <p className={styles.source}>
              {sourceHref ? <Link to={sourceHref}>{sourceLabel}</Link> : sourceLabel}
            </p>
          </div>
        )}

        {!introPlaying && saveError && (
          <div className={styles.saveError} role="alert">
            <p>{t('puzzles.trainer.saveError')}</p>
            <Button
              variant="secondary"
              size="md"
              loading={saving}
              onClick={() => void persist(phase === 'success' ? 'solved' : 'failed')}
            >
              {t('puzzles.trainer.retrySave')}
            </Button>
          </div>
        )}
      </div>

      <div className={styles.trainerMeta}>
        <LinkButton to={analysisHref} variant="secondary" size="md">
          {t('puzzles.trainer.liveAnalysis')}
        </LinkButton>
        {showPreviousPuzzle && (
          <Button
            variant="secondary"
            size="md"
            onClick={onPrevious}
            disabled={navigationLocked || phase === 'wrong'}
          >
            {t('puzzles.trainer.previousPuzzle')}
          </Button>
        )}
      </div>
    </section>
  );
}
