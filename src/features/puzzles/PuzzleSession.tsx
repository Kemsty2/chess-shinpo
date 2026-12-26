import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/Feedback';
import { CheckIcon, PuzzleIcon } from '../../components/ui/icons';
import type { GameEntity, PuzzleEntity, PuzzleReviewResult } from '../../db/database';
import { recordPuzzleReview } from '../../db/puzzleRepositories';
import type { NextStep } from '../games/nextStep';
import { PuzzleTrainer } from './PuzzleTrainer';
import { RELEARN_DELAY_MS } from './srs';
import { THEME_LABELS, type PuzzleTheme } from './types';
import styles from './Puzzles.module.css';

interface SessionState {
  ids: string[];
  index: number;
  correct: number;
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
}

/**
 * One review session for the active theme. Mounted with `key={theme}` so a
 * filter change starts a clean session, count and first-attempt ledger.
 */
export function PuzzleSession({
  theme,
  puzzles,
  duePuzzles,
  games,
  nextStep,
  nextStepError,
  onSelectAllThemes,
}: PuzzleSessionProps) {
  const navigate = useNavigate();
  const [sessionState, setSessionState] = useState<SessionState | null>(null);
  const countedRef = useRef<Set<string>>(new Set());

  const dueSession = useMemo<SessionState | null>(
    () =>
      duePuzzles.length > 0
        ? { ids: duePuzzles.map((puzzle) => puzzle.id), index: 0, correct: 0, finished: false }
        : null,
    [duePuzzles],
  );
  const session = sessionState ?? dueSession;
  const puzzlesById = useMemo(
    () => new Map(puzzles.map((puzzle) => [puzzle.id, puzzle])),
    [puzzles],
  );

  const updateSession = (updater: (current: SessionState) => SessionState) => {
    setSessionState((previous) => {
      const base = previous ?? dueSession;
      return base ? updater(base) : previous;
    });
  };

  const handleReview = async (puzzle: PuzzleEntity, result: PuzzleReviewResult): Promise<void> => {
    const delta = result === 'solved' ? 1 : 0;
    const firstAttempt = !countedRef.current.has(puzzle.id);
    if (firstAttempt) {
      countedRef.current.add(puzzle.id);
      updateSession((current) => ({ ...current, correct: current.correct + delta }));
    }
    try {
      const updated = await recordPuzzleReview(puzzle.id, result, Date.now());
      if (!updated) throw new Error('Puzzle not found.');
    } catch (caught) {
      if (firstAttempt) {
        countedRef.current.delete(puzzle.id);
        updateSession((current) => ({
          ...current,
          correct: Math.max(0, current.correct - delta),
        }));
      }
      throw caught instanceof Error ? caught : new Error('Could not save this review.');
    }
  };

  const handleNext = () => {
    setSessionState((previous) => {
      const base = previous ?? dueSession;
      if (!base) return previous;
      const nextIndex = base.index + 1;
      return nextIndex >= base.ids.length
        ? { ...base, finished: true }
        : { ...base, index: nextIndex };
    });
  };

  const resetSession = () => {
    countedRef.current = new Set();
    setSessionState(null);
  };

  const currentPuzzle =
    session && !session.finished ? puzzlesById.get(session.ids[session.index] ?? '') : undefined;
  const currentGame = currentPuzzle && games ? games.get(currentPuzzle.gameId) : undefined;
  const opponent = currentGame
    ? currentGame.userColor === 'white'
      ? currentGame.black.username
      : currentGame.white.username
    : null;
  const sourceLabel = currentPuzzle
    ? opponent
      ? `From your game vs. ${opponent} · Move ${currentPuzzle.moveNumber}`
      : `Move ${currentPuzzle.moveNumber}`
    : undefined;
  const sourceHref = currentGame ? `/games/${encodeURIComponent(currentGame.id)}` : undefined;
  const missedCount = session?.finished ? session.ids.length - session.correct : 0;
  const relearnMinutes = Math.max(1, Math.round(RELEARN_DELAY_MS / 60_000));

  if (session?.finished) {
    return (
      <section className={styles.summaryCard} aria-label="Session summary">
        <span className={styles.kickerOnCoral}>Review complete</span>
        <h2 className={styles.summaryTitle}>Session complete</h2>
        <p className={styles.summaryText}>
          Solved {session.correct} of {session.ids.length}.
        </p>
        {missedCount > 0 && (
          <p className={styles.summaryText}>
            Missed puzzles return in about {relearnMinutes} minutes for another try.
          </p>
        )}
        <div className={styles.summaryActions}>
          <Button variant="dark" onClick={resetSession}>
            Back to puzzles
          </Button>
          <Button variant="secondary" onClick={() => navigate('/games')}>
            Review a game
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
          title="No puzzles due in this theme"
          description={`No ${THEME_LABELS[theme]} puzzles are due right now. Try another theme or come back after your next review.`}
          action={
            <Button variant="secondary" onClick={onSelectAllThemes}>
              Show all themes
            </Button>
          }
        />
      );
    }
    return (
      <EmptyState
        icon={<CheckIcon />}
        title="You're caught up"
        description="No puzzles are due right now. Review a game or browse lessons to add more practice."
        action={
          <div className={styles.emptyActions}>
            {nextStep && (
              <Button variant="accent" onClick={() => navigate(nextStep.href)}>
                {nextStep.actionLabel}
              </Button>
            )}
            {nextStepError && !nextStep && (
              <Button variant="secondary" onClick={() => navigate('/games')}>
                Open games
              </Button>
            )}
            <Button variant="secondary" onClick={() => navigate('/lessons')}>
              Browse lessons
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
        title="Puzzle unavailable"
        description="This puzzle is no longer in your library. Return to puzzles to pick another."
        action={
          <Button variant="secondary" onClick={resetSession}>
            Back to puzzles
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
        onReview={(result) => handleReview(currentPuzzle, result)}
        onNext={handleNext}
      />
      <p className={styles.sessionSolved}>
        Solved {session.correct} so far · {session.ids.length} in this session
      </p>
    </>
  );
}
