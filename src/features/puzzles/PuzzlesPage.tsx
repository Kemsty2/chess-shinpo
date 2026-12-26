import { useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { EmptyState, ErrorState, Skeleton } from '../../components/ui/Feedback';
import { ArrowRightIcon, CheckIcon, PuzzleIcon } from '../../components/ui/icons';
import { PageHeader } from '../../components/ui/PageHeader';
import { Pill } from '../../components/ui/Pill';
import { useNextStep } from '../games/useNextStep';
import { PracticeTabs } from './PracticeTabs';
import { getDuePuzzles, summarizeThemes } from './summary';
import { isPuzzleTheme, THEME_LABELS, type PuzzleTheme } from './types';
import { usePuzzleLibrary } from './usePuzzleLibrary';
import styles from './Puzzles.module.css';

export function PuzzlesPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { puzzles, now, loading, error, retry } = usePuzzleLibrary();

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
  const activeSummary =
    activeTheme === 'all' ? null : summaries.find((summary) => summary.theme === activeTheme);
  const visibleTotal = activeTheme === 'all' ? (puzzles?.length ?? 0) : (activeSummary?.count ?? 0);
  const visibleThemes = activeTheme === 'all' ? summaries.length : 1;

  // Only read the library for empty-state CTAs; skip the live query while due
  // puzzles are already available for the overview.
  const needsNextStep = puzzles !== undefined && (puzzles.length === 0 || totalDue === 0);
  const { step: nextStep, error: nextStepError } = useNextStep(needsNextStep);

  const selectTheme = (theme: PuzzleTheme | 'all') => {
    if (theme === activeTheme) return;
    if (theme === 'all') setSearchParams({});
    else setSearchParams({ theme });
  };

  const startPuzzle = () => {
    navigate(activeTheme === 'all' ? '/puzzles/play' : `/puzzles/play?theme=${activeTheme}`);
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
        {summaries.map((summary) => {
          const isEmpty = summary.dueCount === 0 && activeTheme !== summary.theme;
          return (
            <Pill
              key={summary.theme}
              active={activeTheme === summary.theme}
              className={isEmpty ? styles.pillQuiet : undefined}
              onClick={() => selectTheme(summary.theme)}
            >
              {THEME_LABELS[summary.theme]}{' '}
              <span className={styles.pillCount}>
                {summary.dueCount} <span className="sr-only">due</span>
              </span>
            </Pill>
          );
        })}
      </div>

      {duePuzzles.length > 0 ? (
        <section className={styles.startCard} aria-labelledby="start-puzzle-heading">
          <div className={styles.startCopy}>
            <span className={styles.kicker}>Due review</span>
            <h2 id="start-puzzle-heading" className={styles.startTitle}>
              {duePuzzles.length === 1 ? '1 puzzle ready' : `${duePuzzles.length} puzzles ready`}
            </h2>
            <p className={styles.startText}>
              {activeTheme === 'all'
                ? 'Solve positions from your own games. Progress saves as you go.'
                : `Practice ${THEME_LABELS[activeTheme].toLowerCase()} positions from your games.`}
            </p>
            <dl className={styles.startStats}>
              <div className={styles.startStat}>
                <dt>Due</dt>
                <dd>{duePuzzles.length}</dd>
              </div>
              <div className={styles.startStat}>
                <dt>Total</dt>
                <dd>{visibleTotal}</dd>
              </div>
              <div className={styles.startStat}>
                <dt>Themes</dt>
                <dd>{visibleThemes}</dd>
              </div>
            </dl>
          </div>
          <div className={styles.startActions}>
            <Button variant="primary" onClick={startPuzzle} iconRight={<ArrowRightIcon />}>
              Start puzzles
            </Button>
          </div>
        </section>
      ) : activeTheme !== 'all' ? (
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
      )}
    </div>
  );
}
