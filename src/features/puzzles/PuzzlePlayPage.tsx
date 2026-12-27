import { useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { EmptyState, ErrorState, Skeleton } from '../../components/ui/Feedback';
import { cx } from '../../components/ui/cx';
import { IconButton } from '../../components/ui/IconButton';
import { ChevronLeftIcon, PuzzleIcon } from '../../components/ui/icons';
import { useI18n } from '../../i18n';
import { useNextStep } from '../games/useNextStep';
import { PuzzleSession } from './PuzzleSession';
import { getDuePuzzles } from './summary';
import { isPuzzleTheme, THEME_LABELS, type PuzzleTheme } from './types';
import { usePuzzleLibrary } from './usePuzzleLibrary';
import styles from './Puzzles.module.css';

export function PuzzlePlayPage() {
  const { t } = useI18n();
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

  const pageTitle =
    activeTheme === 'all' ? t('puzzles.playPage.titleSolve') : THEME_LABELS[activeTheme];
  const backHref = activeTheme === 'all' ? '/puzzles' : `/puzzles?theme=${activeTheme}`;

  const backBar = (
    <div className={styles.playTop}>
      <IconButton label={t('puzzles.playPage.backToOverview')} onClick={() => navigate(backHref)}>
        <ChevronLeftIcon />
      </IconButton>
      <span className={styles.kicker}>
        {activeTheme === 'all' ? t('puzzles.playPage.kicker') : THEME_LABELS[activeTheme]}
      </span>
    </div>
  );

  if (loading) {
    return (
      <div className={styles.page}>
        {backBar}
        <div className={styles.loadingBlock} role="status">
          <span className="sr-only">{t('puzzles.playPage.loading')}</span>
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
          title={t('puzzles.errors.prepareTitle')}
          description={error}
          retryLabel={t('puzzles.errors.tryAgain')}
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
          title={t('puzzles.empty.noPuzzlesTitle')}
          description={t('puzzles.empty.noPuzzlesDescription')}
          action={
            nextStep ? (
              <Button variant="accent" onClick={() => navigate(nextStep.href)}>
                {nextStep.actionLabel}
              </Button>
            ) : nextStepError ? (
              <Button variant="secondary" onClick={() => navigate('/games')}>
                {t('puzzles.actions.openGames')}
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
          <p>{t('puzzles.errors.refresh', { error })}</p>
          <Button variant="secondary" size="sm" onClick={retry}>
            {t('puzzles.errors.retryRefresh')}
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
