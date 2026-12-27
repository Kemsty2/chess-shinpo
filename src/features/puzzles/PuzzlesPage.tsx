import { useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { EmptyState, ErrorState, Skeleton } from '../../components/ui/Feedback';
import { ArrowRightIcon, CheckIcon, PuzzleIcon } from '../../components/ui/icons';
import { PageHeader } from '../../components/ui/PageHeader';
import { Pill } from '../../components/ui/Pill';
import { useI18n } from '../../i18n';
import { useNextStep } from '../games/useNextStep';
import { PracticeTabs } from './PracticeTabs';
import { getDuePuzzles, summarizeThemes } from './summary';
import { isPuzzleTheme, THEME_LABELS, type PuzzleTheme } from './types';
import { usePuzzleLibrary } from './usePuzzleLibrary';
import styles from './Puzzles.module.css';

export function PuzzlesPage() {
  const { t } = useI18n();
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
        overline={t('puzzles.puzzlesPage.overline')}
        title={t('puzzles.puzzlesPage.title')}
        description={t('puzzles.puzzlesPage.description')}
      />
      <PracticeTabs />
    </>
  );

  if (loading) {
    return (
      <div className={styles.page}>
        {header}
        <div className={styles.loadingBlock} role="status">
          <span className="sr-only">{t('puzzles.puzzlesPage.loading')}</span>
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
        {header}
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
    <div className={styles.page}>
      {header}

      {error && (
        <div className={styles.syncWarning} role="alert">
          <p>{t('puzzles.errors.refresh', { error })}</p>
          <Button variant="secondary" size="sm" onClick={retry}>
            {t('puzzles.errors.retryRefresh')}
          </Button>
        </div>
      )}

      <div
        className={styles.themeFilters}
        role="group"
        aria-label={t('puzzles.puzzlesPage.filterLabel')}
      >
        <Pill active={activeTheme === 'all'} onClick={() => selectTheme('all')}>
          {t('puzzles.puzzlesPage.allThemes')}{' '}
          <span className={styles.pillCount}>
            {totalDue} <span className="sr-only">{t('puzzles.puzzlesPage.dueTag')}</span>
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
                {summary.dueCount}{' '}
                <span className="sr-only">{t('puzzles.puzzlesPage.dueTag')}</span>
              </span>
            </Pill>
          );
        })}
      </div>

      {duePuzzles.length > 0 ? (
        <section className={styles.startCard} aria-labelledby="start-puzzle-heading">
          <div className={styles.startCopy}>
            <span className={styles.kicker}>{t('puzzles.puzzlesPage.dueReview')}</span>
            <h2 id="start-puzzle-heading" className={styles.startTitle}>
              {t('puzzles.puzzlesPage.readyCount', { count: duePuzzles.length })}
            </h2>
            <p className={styles.startText}>
              {activeTheme === 'all'
                ? t('puzzles.puzzlesPage.startTextAll')
                : t('puzzles.puzzlesPage.startTextTheme', {
                    theme: THEME_LABELS[activeTheme].toLowerCase(),
                  })}
            </p>
            <dl className={styles.startStats}>
              <div className={styles.startStat}>
                <dt>{t('puzzles.puzzlesPage.due')}</dt>
                <dd>{duePuzzles.length}</dd>
              </div>
              <div className={styles.startStat}>
                <dt>{t('puzzles.puzzlesPage.total')}</dt>
                <dd>{visibleTotal}</dd>
              </div>
              <div className={styles.startStat}>
                <dt>{t('puzzles.puzzlesPage.themes')}</dt>
                <dd>{visibleThemes}</dd>
              </div>
            </dl>
          </div>
          <div className={styles.startActions}>
            <Button variant="primary" onClick={startPuzzle} iconRight={<ArrowRightIcon />}>
              {t('puzzles.puzzlesPage.startPuzzles')}
            </Button>
          </div>
        </section>
      ) : activeTheme !== 'all' ? (
        <EmptyState
          icon={<PuzzleIcon />}
          title={t('puzzles.empty.noDueInThemeTitle')}
          description={t('puzzles.empty.noDueInThemeDescription', {
            theme: THEME_LABELS[activeTheme],
          })}
          action={
            <Button variant="secondary" onClick={() => selectTheme('all')}>
              {t('puzzles.actions.showAllThemes')}
            </Button>
          }
        />
      ) : (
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
      )}
    </div>
  );
}
