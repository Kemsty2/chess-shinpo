import { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { Chip } from '../../components/ui/Chip';
import { EmptyState, ErrorState, Skeleton } from '../../components/ui/Feedback';
import { PuzzleIcon } from '../../components/ui/icons';
import { PageHeader } from '../../components/ui/PageHeader';
import { ProgressBar } from '../../components/ui/ProgressBar';
import { useI18n } from '../../i18n';
import { CoachPanel } from '../coach/CoachPanel';
import { formatDateTime } from '../games/format';
import { useNextStep } from '../games/useNextStep';
import { THEME_LESSONS } from './lessonContent';
import { PracticeTabs } from './PracticeTabs';
import { summarizeThemes } from './summary';
import { THEME_LABELS } from './types';
import { usePuzzleLibrary } from './usePuzzleLibrary';
import styles from './Lessons.module.css';

export function LessonsPage() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { puzzles, now, loading, error, retry } = usePuzzleLibrary();
  // Theme lessons describe the user's own recurring mistakes; generated
  // coach puzzles are shown in the AI lessons section instead.
  const gamePuzzles = useMemo(
    () => (puzzles ? puzzles.filter((puzzle) => puzzle.origin !== 'generated') : []),
    [puzzles],
  );
  const summaries = useMemo(() => summarizeThemes(gamePuzzles, now), [gamePuzzles, now]);
  // Only read the library for the empty-state CTA; skip the live query when
  // lesson themes already exist.
  const { step: nextStep, error: nextStepError } = useNextStep(
    puzzles !== undefined && summaries.length === 0,
  );

  const header = (
    <>
      <PageHeader
        overline={t('puzzles.lessonsPage.overline')}
        title={t('puzzles.lessonsPage.title')}
        description={t('puzzles.lessonsPage.description')}
      />
      <PracticeTabs />
    </>
  );

  if (loading) {
    return (
      <div className={styles.page}>
        {header}
        <div className={styles.loadingBlock} role="status">
          <span className="sr-only">{t('puzzles.lessonsPage.loading')}</span>
          <Skeleton width="42%" height={18} />
          <Skeleton width="100%" height={160} />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className={styles.page}>
        {header}
        <ErrorState
          title={t('puzzles.lessonsPage.errorTitle')}
          description={error}
          retryLabel={t('puzzles.errors.tryAgain')}
          onRetry={retry}
        />
      </div>
    );
  }

  if (summaries.length === 0) {
    return (
      <div className={styles.page}>
        {header}
        <EmptyState
          icon={<PuzzleIcon />}
          title={t('puzzles.lessonsPage.emptyTitle')}
          description={t('puzzles.lessonsPage.emptyDescription')}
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
        <CoachPanel />
      </div>
    );
  }

  return (
    <div className={styles.page}>
      {header}
      <ul className={styles.lessonList} aria-label={t('puzzles.lessonsPage.listLabel')}>
        {summaries.map((summary) => {
          const lesson = THEME_LESSONS[summary.theme];
          const label = THEME_LABELS[summary.theme];
          return (
            <li key={summary.theme}>
              <Link to={`/lessons/${summary.theme}`} className={styles.lessonCard}>
                <div className={styles.lessonHead}>
                  <span className={styles.kicker}>{lesson.overline}</span>
                  <Chip tone={summary.dueCount > 0 ? 'coral' : 'neutral'}>
                    {summary.dueCount > 0
                      ? t('puzzles.lessonsPage.dueCount', { count: summary.dueCount })
                      : t('puzzles.lessonsPage.caughtUp')}
                  </Chip>
                </div>
                <h2 className={styles.lessonTitle}>{label}</h2>
                <p className={styles.lessonConcept}>{lesson.concept}</p>
                <div className={styles.lessonStats}>
                  <span>{t('puzzles.lessonsPage.mistakeCount', { count: summary.count })}</span>
                  <span>
                    {t('puzzles.lessonsPage.avgLoss', {
                      value: Math.round(summary.averageDrop),
                    })}
                  </span>
                </div>
                <ProgressBar
                  value={summary.mastery}
                  label={t('puzzles.lessonsPage.masteryLabel', { theme: label })}
                />
                <div className={styles.lessonFootRow}>
                  <span className={styles.lessonFoot}>
                    {summary.lastDrilledAt !== null
                      ? t('puzzles.lessonsPage.lastDrilled', {
                          date: formatDateTime(summary.lastDrilledAt),
                        })
                      : t('puzzles.lessonsPage.notDrilled')}
                  </span>
                  <span className={styles.lessonCta}>{t('puzzles.lessonsPage.openLesson')} →</span>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
      <CoachPanel />
    </div>
  );
}
