import { useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { EmptyState, ErrorState, Skeleton } from '../../components/ui/Feedback';
import { PuzzleIcon } from '../../components/ui/icons';
import { PageHeader } from '../../components/ui/PageHeader';
import { Pill } from '../../components/ui/Pill';
import { useNextStep } from '../games/useNextStep';
import { PracticeTabs } from './PracticeTabs';
import { PuzzleSession } from './PuzzleSession';
import { getDuePuzzles, summarizeThemes } from './summary';
import { isPuzzleTheme, THEME_LABELS, type PuzzleTheme } from './types';
import { usePuzzleLibrary } from './usePuzzleLibrary';
import styles from './Puzzles.module.css';

export function PuzzlesPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { puzzles, games, now, loading, error, retry } = usePuzzleLibrary();

  const themeParam = searchParams.get('theme');
  const activeTheme: PuzzleTheme | 'all' = isPuzzleTheme(themeParam) ? themeParam : 'all';

  const duePuzzles = useMemo(
    () => (puzzles ? getDuePuzzles(puzzles, now, activeTheme) : []),
    [puzzles, activeTheme, now],
  );
  const summaries = useMemo(() => (puzzles ? summarizeThemes(puzzles, now) : []), [puzzles, now]);
  const totalDue = useMemo(
    () => summaries.reduce((sum, summary) => sum + summary.dueCount, 0),
    [summaries],
  );

  // Only read the library for empty-state CTAs; skip the live query while a
  // due session is waiting so the whole games table is not loaded twice.
  const needsNextStep = puzzles !== undefined && (puzzles.length === 0 || duePuzzles.length === 0);
  const { step: nextStep, error: nextStepError } = useNextStep(needsNextStep);

  const selectTheme = (theme: PuzzleTheme | 'all') => {
    if (theme === activeTheme) return;
    if (theme === 'all') setSearchParams({});
    else setSearchParams({ theme });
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

  // Only block the page when there is nothing usable to show. If the backfill
  // failed but puzzles already exist locally, keep them usable and show an
  // inline retry banner instead.
  if (error && !(puzzles && puzzles.length > 0)) {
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

  return (
    <div className={styles.page}>
      {header}

      {error && (
        <div className={styles.syncWarning} role="alert">
          <p>Couldn&apos;t refresh puzzles: {error}</p>
          <Button variant="secondary" size="sm" onClick={retry}>
            Retry refresh
          </Button>
        </div>
      )}

      <div className={styles.themeFilters} role="group" aria-label="Filter puzzles by theme">
        <Pill active={activeTheme === 'all'} onClick={() => selectTheme('all')}>
          All themes{' '}
          <span className={styles.pillCount}>
            {totalDue} <span className="sr-only">due</span>
          </span>
        </Pill>
        {summaries.map((summary) => (
          <Pill
            key={summary.theme}
            active={activeTheme === summary.theme}
            onClick={() => selectTheme(summary.theme)}
          >
            {THEME_LABELS[summary.theme]}{' '}
            <span className={styles.pillCount}>
              {summary.dueCount} <span className="sr-only">due</span>
            </span>
          </Pill>
        ))}
      </div>

      <PuzzleSession
        key={activeTheme}
        theme={activeTheme}
        puzzles={allPuzzles}
        duePuzzles={duePuzzles}
        games={games}
        nextStep={nextStep}
        nextStepError={nextStepError}
        onSelectAllThemes={() => selectTheme('all')}
      />
    </div>
  );
}
