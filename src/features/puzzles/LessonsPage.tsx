import { Link, useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { Chip } from '../../components/ui/Chip';
import { EmptyState, ErrorState, Skeleton } from '../../components/ui/Feedback';
import { PuzzleIcon } from '../../components/ui/icons';
import { PageHeader } from '../../components/ui/PageHeader';
import { ProgressBar } from '../../components/ui/ProgressBar';
import { formatDateTime } from '../games/format';
import { useNextStep } from '../games/useNextStep';
import { THEME_LESSONS } from './lessonContent';
import { PracticeTabs } from './PracticeTabs';
import { summarizeThemes } from './summary';
import { THEME_LABELS } from './types';
import { usePuzzleLibrary } from './usePuzzleLibrary';
import styles from './Lessons.module.css';

export function LessonsPage() {
  const navigate = useNavigate();
  const { puzzles, now, loading, error, retry } = usePuzzleLibrary();
  const summaries = puzzles ? summarizeThemes(puzzles, now) : [];
  // Only read the library for the empty-state CTA; skip the live query when
  // lesson themes already exist.
  const { step: nextStep, error: nextStepError } = useNextStep(
    puzzles !== undefined && summaries.length === 0,
  );

  const header = (
    <>
      <PageHeader
        overline="Themes"
        title="Lessons"
        description="The mistakes you repeat, grouped into themes with examples from your games."
      />
      <PracticeTabs />
    </>
  );

  if (loading) {
    return (
      <div className={styles.page}>
        {header}
        <div className={styles.loadingBlock} role="status">
          <span className="sr-only">Loading lessons…</span>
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
          title="Couldn't prepare lessons"
          description={error}
          retryLabel="Try again"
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
          title="No lessons yet"
          description="Analyze a game and your mistakes will be grouped into lessons by theme."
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
      <ul className={styles.lessonList} aria-label="Lesson themes">
        {summaries.map((summary) => {
          const lesson = THEME_LESSONS[summary.theme];
          const label = THEME_LABELS[summary.theme];
          return (
            <li key={summary.theme}>
              <Link to={`/lessons/${summary.theme}`} className={styles.lessonCard}>
                <div className={styles.lessonHead}>
                  <span className={styles.kicker}>{lesson.overline}</span>
                  <Chip tone={summary.dueCount > 0 ? 'coral' : 'neutral'}>
                    {summary.dueCount > 0 ? `${summary.dueCount} due` : 'Caught up'}
                  </Chip>
                </div>
                <h2 className={styles.lessonTitle}>{label}</h2>
                <p className={styles.lessonConcept}>{lesson.concept}</p>
                <div className={styles.lessonStats}>
                  <span>
                    {summary.count} {summary.count === 1 ? 'mistake' : 'mistakes'}
                  </span>
                  <span>{Math.round(summary.averageDrop)}% avg loss</span>
                </div>
                <ProgressBar value={summary.mastery} label={`${label} mastery`} />
                <span className={styles.lessonFoot}>
                  {summary.lastDrilledAt !== null
                    ? `Last drilled ${formatDateTime(summary.lastDrilledAt)}`
                    : 'Not drilled yet'}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
