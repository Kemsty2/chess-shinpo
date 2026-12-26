import { useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { EmptyState, ErrorState, Skeleton } from '../../components/ui/Feedback';
import { cx } from '../../components/ui/cx';
import { IconButton } from '../../components/ui/IconButton';
import { ChevronLeftIcon, PuzzleIcon } from '../../components/ui/icons';
import { useNextStep } from '../games/useNextStep';
import { PuzzleSession } from './PuzzleSession';
import { getDuePuzzles } from './summary';
import { isPuzzleTheme, THEME_LABELS, type PuzzleTheme } from './types';
import { usePuzzleLibrary } from './usePuzzleLibrary';
import styles from './Puzzles.module.css';

export function PuzzlePlayPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { puzzles, games, now, loading, error, retry } = usePuzzleLibrary();

  const themeParam = searchParams.get('theme');
  const activeTheme: PuzzleTheme | 'all' = isPuzzleTheme(themeParam) ? themeParam : 'all';

  const duePuzzles = useMemo(
    () => (puzzles ? getDuePuzzles(puzzles, now, activeTheme) : []),
    [puzzles, activeTheme, now],
  );
  const needsNextStep = puzzles !== undefined && (puzzles.length === 0 || duePuzzles.length === 0);
  const { step: nextStep, error: nextStepError } = useNextStep(needsNextStep);

  const pageTitle = activeTheme === 'all' ? 'Solve puzzles' : THEME_LABELS[activeTheme];
  const backHref = activeTheme === 'all' ? '/puzzles' : `/puzzles?theme=${activeTheme}`;

  const backBar = (
    <div className={styles.playTop}>
      <IconButton label="Back to puzzle overview" onClick={() => navigate(backHref)}>
        <ChevronLeftIcon />
      </IconButton>
      <span className={styles.kicker}>
        {activeTheme === 'all' ? 'Puzzles' : THEME_LABELS[activeTheme]}
      </span>
    </div>
  );

  if (loading) {
    return (
      <div className={styles.page}>
        {backBar}
        <div className={styles.loadingBlock} role="status">
          <span className="sr-only">Loading puzzle…</span>
          <Skeleton width="46%" height={22} />
          <Skeleton width="100%" height={420} />
        </div>
      </div>
    );
  }

  if (error && !(puzzles && puzzles.length > 0)) {
    return (
      <div className={styles.page}>
        {backBar}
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
        {backBar}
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
    <div className={cx(styles.page, styles.playPage)}>
      {backBar}
      <h1 className="sr-only">{pageTitle}</h1>

      {error && (
        <div className={styles.syncWarning} role="alert">
          <p>Couldn&apos;t refresh puzzles: {error}</p>
          <Button variant="secondary" size="sm" onClick={retry}>
            Retry refresh
          </Button>
        </div>
      )}

      <PuzzleSession
        key={activeTheme}
        theme={activeTheme}
        puzzles={allPuzzles}
        duePuzzles={duePuzzles}
        games={games}
        nextStep={nextStep}
        nextStepError={nextStepError}
        onSelectAllThemes={() => navigate('/puzzles/play')}
        onBackToPuzzles={() => navigate(backHref)}
      />
    </div>
  );
}
