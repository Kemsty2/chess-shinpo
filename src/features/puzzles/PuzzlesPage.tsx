import { useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { EmptyState, ErrorState, Skeleton } from '../../components/ui/Feedback';
import { CheckIcon, PuzzleIcon } from '../../components/ui/icons';
import { PageHeader } from '../../components/ui/PageHeader';
import { Pill } from '../../components/ui/Pill';
import type { PuzzleEntity, PuzzleReviewResult } from '../../db/database';
import { recordPuzzleReview } from '../../db/puzzleRepositories';
import { useNextStep } from '../games/useNextStep';
import { PracticeTabs } from './PracticeTabs';
import { PuzzleTrainer } from './PuzzleTrainer';
import { getDuePuzzles, summarizeThemes } from './summary';
import { isPuzzleTheme, THEME_LABELS, type PuzzleTheme } from './types';
import { usePuzzleLibrary } from './usePuzzleLibrary';
import styles from './Puzzles.module.css';

interface SessionState {
  ids: string[];
  index: number;
  correct: number;
  finished: boolean;
}

export function PuzzlesPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { puzzles, games, now, loading, error, retry } = usePuzzleLibrary();
  // Only read the library for the empty-state CTA; skip the live query when
  // puzzles already exist so the whole games table is not loaded twice.
  const { step: nextStep, error: nextStepError } = useNextStep(
    puzzles !== undefined && puzzles.length === 0,
  );
  const [sessionState, setSessionState] = useState<SessionState | null>(null);
  const countedRef = useRef<Set<string>>(new Set());

  const themeParam = searchParams.get('theme');
  const activeTheme: PuzzleTheme | 'all' = isPuzzleTheme(themeParam) ? themeParam : 'all';

  const duePuzzles = useMemo(
    () => (puzzles ? getDuePuzzles(puzzles, now, activeTheme) : []),
    [puzzles, activeTheme, now],
  );
  const summaries = useMemo(() => (puzzles ? summarizeThemes(puzzles, now) : []), [puzzles, now]);
  const puzzlesById = useMemo(
    () => new Map((puzzles ?? []).map((puzzle) => [puzzle.id, puzzle])),
    [puzzles],
  );

  const session: SessionState | null =
    sessionState ??
    (duePuzzles.length > 0
      ? { ids: duePuzzles.map((puzzle) => puzzle.id), index: 0, correct: 0, finished: false }
      : null);

  const selectTheme = (theme: PuzzleTheme | 'all') => {
    setSessionState(null);
    countedRef.current = new Set();
    if (theme === 'all') setSearchParams({});
    else setSearchParams({ theme });
  };

  const updateSession = (updater: (current: SessionState) => SessionState) => {
    setSessionState((previous) => {
      const base = previous ?? session;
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
      const base = previous ?? session;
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

  const header = (
    <>
      <PageHeader
        overline="Practice"
        title="Your puzzles"
        description="Puzzles built from your own mistakes and scheduled with spaced repetition."
      />
      <PracticeTabs />
    </>
  );

  if (loading) {
    return (
      <div className={styles.page}>
        {header}
        <div className={styles.loadingBlock} role="status">
          <span className="sr-only">Loading puzzles…</span>
          <Skeleton width="46%" height={22} />
          <Skeleton width="100%" height={320} />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className={styles.page}>
        {header}
        <ErrorState
          title="Couldn't prepare puzzles"
          description={error}
          retryLabel="Try again"
          onRetry={retry}
        />
      </div>
    );
  }

  const allPuzzles = puzzles ?? [];
  if (allPuzzles.length === 0) {
    return (
      <div className={styles.page}>
        {header}
        <EmptyState
          icon={<PuzzleIcon />}
          title="No puzzles yet"
          description="Analyze a game and your mistakes will turn into review puzzles here."
          action={
            nextStep ? (
              <Button variant="accent" onClick={() => navigate(nextStep.href)}>
                {nextStep.actionLabel}
              </Button>
            ) : nextStepError ? (
              <Button variant="secondary" onClick={() => navigate('/games')}>
                Open games
              </Button>
            ) : undefined
          }
        />
      </div>
    );
  }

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

  return (
    <div className={styles.page}>
      {header}

      <div className={styles.themeFilters} role="group" aria-label="Filter puzzles by theme">
        <Pill active={activeTheme === 'all'} onClick={() => selectTheme('all')}>
          All themes
        </Pill>
        {summaries.map((summary) => (
          <Pill
            key={summary.theme}
            active={activeTheme === summary.theme}
            onClick={() => selectTheme(summary.theme)}
          >
            {THEME_LABELS[summary.theme]}
          </Pill>
        ))}
      </div>

      {session?.finished ? (
        <section className={styles.summaryCard} aria-label="Session summary">
          <span className={styles.kickerOnCoral}>Review complete</span>
          <h2 className={styles.summaryTitle}>Session complete</h2>
          <p className={styles.summaryText}>
            Solved {session.correct} of {session.ids.length}.
          </p>
          <div className={styles.summaryActions}>
            <Button variant="dark" onClick={resetSession}>
              Back to puzzles
            </Button>
            <Button variant="secondary" onClick={() => navigate('/games')}>
              Review a game
            </Button>
          </div>
        </section>
      ) : !session ? (
        duePuzzles.length === 0 && activeTheme !== 'all' ? (
          <EmptyState
            icon={<PuzzleIcon />}
            title="No puzzles due in this theme"
            description={`No ${THEME_LABELS[activeTheme]} puzzles are due right now. Try another theme or come back after your next review.`}
            action={
              <Button variant="secondary" onClick={() => selectTheme('all')}>
                Show all themes
              </Button>
            }
          />
        ) : (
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
        )
      ) : currentPuzzle && session ? (
        <>
          <PuzzleTrainer
            key={currentPuzzle.id}
            puzzle={currentPuzzle}
            index={session.index}
            total={session.ids.length}
            sourceLabel={sourceLabel}
            onReview={(result) => handleReview(currentPuzzle, result)}
            onNext={handleNext}
          />
          <p className={styles.sessionSolved}>
            Solved {session.correct} so far · {duePuzzles.length} still due
          </p>
        </>
      ) : (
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
      )}
    </div>
  );
}
