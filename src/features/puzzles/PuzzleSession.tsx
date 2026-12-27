import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/Feedback';
import { CheckIcon, PuzzleIcon } from '../../components/ui/icons';
import type { GameEntity, PuzzleEntity, PuzzleReviewResult } from '../../db/database';
import { recordPuzzleReview } from '../../db/puzzleRepositories';
import { useI18n } from '../../i18n';
import type { NextStep } from '../games/nextStep';
import { PuzzleTrainer, type PuzzleAnswerState } from './PuzzleTrainer';
import { RELEARN_DELAY_MS } from './srs';
import { THEME_LABELS, type PuzzleTheme } from './types';
import styles from './Puzzles.module.css';

interface SessionState {
  ids: string[];
  index: number;
  answers: Record<string, PuzzleAnswerState>;
  finished: boolean;
}

export interface PuzzleSessionProps {
  theme: PuzzleTheme | 'all';
  puzzles: PuzzleEntity[];
  duePuzzles: PuzzleEntity[];
  games: Map<string, GameEntity> | undefined;
  nextStep: NextStep | undefined;
  nextStepError: string | null;
  onSelectAllThemes: () => void;
  onBackToPuzzles: () => void;
}

/**
 * One review session for the active theme. Mounted with `key={theme}` so a
 * filter change starts a clean session, count and answer ledger.
 */
export function PuzzleSession({
  theme,
  puzzles,
  duePuzzles,
  games,
  nextStep,
  nextStepError,
  onSelectAllThemes,
  onBackToPuzzles,
}: PuzzleSessionProps) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [sessionState, setSessionState] = useState<SessionState | null>(null);
  const [hasNavigated, setHasNavigated] = useState(false);
  const summaryHeadingRef = useRef<HTMLHeadingElement>(null);
  const summaryFocusedRef = useRef(false);

  const dueSession = useMemo<SessionState | null>(
    () =>
      duePuzzles.length > 0
        ? {
            ids: duePuzzles.map((puzzle) => puzzle.id),
            index: 0,
            answers: {},
            finished: false,
          }
        : null,
    [duePuzzles],
  );
  const session = sessionState ?? dueSession;
  const puzzlesById = useMemo(
    () => new Map(puzzles.map((puzzle) => [puzzle.id, puzzle])),
    [puzzles],
  );

  const handleReview = async (puzzle: PuzzleEntity, result: PuzzleReviewResult): Promise<void> => {
    try {
      const updated = await recordPuzzleReview(puzzle.id, result, Date.now());
      if (!updated) throw new Error(t('puzzles.errors.puzzleNotFound'));
    } catch (caught) {
      throw caught instanceof Error ? caught : new Error(t('puzzles.errors.saveReview'));
    }
  };

  const handleAnswer = (puzzleId: string, answer: PuzzleAnswerState) => {
    setSessionState((previous) => {
      const base = previous ?? dueSession;
      if (!base) return previous;
      return { ...base, answers: { ...base.answers, [puzzleId]: answer } };
    });
  };

  const handleNext = () => {
    setSessionState((previous) => {
      const base = previous ?? dueSession;
      if (!base) return previous;
      const currentId = base.ids[base.index];
      // Never advance past an unanswered puzzle, even if a caller bypasses
      // the disabled navigation button.
      if (!currentId || !base.answers[currentId]) return previous;
      const nextIndex = base.index + 1;
      return nextIndex >= base.ids.length
        ? { ...base, finished: true }
        : { ...base, index: nextIndex };
    });
    setHasNavigated(true);
  };

  const handlePrevious = () => {
    setSessionState((previous) => {
      const base = previous ?? dueSession;
      if (!base || base.index === 0) return previous;
      return { ...base, index: base.index - 1 };
    });
    setHasNavigated(true);
  };

  const answerValues = session ? Object.values(session.answers) : [];
  const solvedCount = answerValues.filter((answer) => answer.correct).length;
  const missedCount = answerValues.filter((answer) => !answer.correct).length;
  const isFinished = Boolean(session?.finished);

  useEffect(() => {
    if (!isFinished || summaryFocusedRef.current) return;
    summaryFocusedRef.current = true;
    summaryHeadingRef.current?.focus();
  }, [isFinished]);

  const currentPuzzle =
    session && !session.finished ? puzzlesById.get(session.ids[session.index] ?? '') : undefined;
  const currentAnswer = currentPuzzle ? (session?.answers[currentPuzzle.id] ?? null) : null;
  const currentGenerated = currentPuzzle?.origin === 'generated';
  const currentGame =
    currentPuzzle && !currentGenerated && games ? games.get(currentPuzzle.gameId) : undefined;
  const opponent = currentGame
    ? currentGame.userColor === 'white'
      ? currentGame.black.username
      : currentGame.white.username
    : null;
  const generatedMoves = currentPuzzle
    ? Math.max(1, Math.ceil(currentPuzzle.bestLine.length / 2))
    : 1;
  const sourceLabel = currentPuzzle
    ? currentGenerated
      ? t('puzzles.session.sourceGenerated', {
          theme: THEME_LABELS[currentPuzzle.theme],
          count: generatedMoves,
        })
      : opponent
        ? t('puzzles.session.sourceVs', { opponent, move: currentPuzzle.moveNumber })
        : t('puzzles.session.sourceMove', { move: currentPuzzle.moveNumber })
    : undefined;
  const sourceHref = currentGenerated
    ? currentPuzzle?.lessonId
      ? `/lessons/ai/${encodeURIComponent(currentPuzzle.lessonId)}`
      : undefined
    : currentGame
      ? `/games/${encodeURIComponent(currentGame.id)}`
      : undefined;
  const relearnMinutes = Math.max(1, Math.round(RELEARN_DELAY_MS / 60_000));

  if (session?.finished) {
    return (
      <section className={styles.summaryCard} aria-label={t('puzzles.session.summaryLabel')}>
        <span className={styles.kickerOnCoral}>{t('puzzles.session.reviewComplete')}</span>
        <h2 ref={summaryHeadingRef} tabIndex={-1} className={styles.summaryTitle}>
          {t('puzzles.session.sessionComplete')}
        </h2>
        <p className={styles.summaryText}>
          {t('puzzles.session.solvedOf', { solved: solvedCount, total: session.ids.length })}
        </p>
        {missedCount > 0 && (
          <p className={styles.summaryText}>
            {t('puzzles.session.missedReturn', { minutes: relearnMinutes })}
          </p>
        )}
        <div className={styles.summaryActions}>
          <Button variant="dark" onClick={onBackToPuzzles}>
            {t('puzzles.actions.backToPuzzles')}
          </Button>
          <Button variant="light" onClick={() => navigate('/games')}>
            {t('puzzles.session.reviewGame')}
          </Button>
        </div>
      </section>
    );
  }

  if (!session) {
    if (theme !== 'all') {
      return (
        <EmptyState
          icon={<PuzzleIcon />}
          title={t('puzzles.empty.noDueInThemeTitle')}
          description={t('puzzles.empty.noDueInThemeDescription', { theme: THEME_LABELS[theme] })}
          action={
            <Button variant="secondary" onClick={onSelectAllThemes}>
              {t('puzzles.actions.showAllThemes')}
            </Button>
          }
        />
      );
    }
    return (
      <EmptyState
        icon={<CheckIcon />}
        title={t('puzzles.empty.caughtUpTitle')}
        description={t('puzzles.empty.caughtUpDescription')}
        action={
          <div className={styles.emptyActions}>
            {nextStep && (
              <Button variant="accent" onClick={() => navigate(nextStep.href)}>
                {nextStep.actionLabel}
              </Button>
            )}
            {nextStepError && !nextStep && (
              <Button variant="secondary" onClick={() => navigate('/games')}>
                {t('puzzles.actions.openGames')}
              </Button>
            )}
            <Button variant="secondary" onClick={() => navigate('/lessons')}>
              {t('puzzles.actions.browseLessons')}
            </Button>
          </div>
        }
      />
    );
  }

  if (!currentPuzzle) {
    return (
      <EmptyState
        icon={<PuzzleIcon />}
        title={t('puzzles.empty.puzzleUnavailableTitle')}
        description={t('puzzles.empty.puzzleUnavailableDescription')}
        action={
          <Button variant="secondary" onClick={onBackToPuzzles}>
            {t('puzzles.actions.backToPuzzles')}
          </Button>
        }
      />
    );
  }

  return (
    <>
      <PuzzleTrainer
        key={currentPuzzle.id}
        puzzle={currentPuzzle}
        index={session.index}
        total={session.ids.length}
        sourceLabel={sourceLabel}
        sourceHref={sourceHref}
        game={currentGame}
        initialAnswer={currentAnswer}
        autoFocus={hasNavigated}
        onAnswer={(answer) => handleAnswer(currentPuzzle.id, answer)}
        onReview={(result) => handleReview(currentPuzzle, result)}
        onNext={handleNext}
        onPrevious={handlePrevious}
      />
      <p className={styles.sessionSolved}>
        {t('puzzles.session.solvedSoFar', { solved: solvedCount, total: session.ids.length })}
      </p>
    </>
  );
}
