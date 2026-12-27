import { useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { useI18n } from '../../i18n';
import type { ThemeSummary } from '../puzzles/summary';
import { THEME_LABELS } from '../puzzles/types';
import styles from './Home.module.css';

export interface TodayReviewCardProps {
  dueCount: number;
  weakest: ThemeSummary | null;
  puzzlesSolved: number;
  puzzleAttempts: number;
}

export function TodayReviewCard({
  dueCount,
  weakest,
  puzzlesSolved,
  puzzleAttempts,
}: TodayReviewCardProps) {
  const { t } = useI18n();
  const navigate = useNavigate();

  return (
    <Card
      variant="coral"
      className={styles.reviewCard}
      role="region"
      aria-label={t('home.today.label')}
    >
      <div className={styles.reviewCopy}>
        <span className={styles.kickerOnCoral}>{t('home.today.label')}</span>
        <h2 className={styles.reviewTitle}>
          {dueCount > 0 ? t('home.today.dueTitle', { count: dueCount }) : t('home.today.caughtUp')}
        </h2>
        <p className={styles.reviewText}>
          {weakest
            ? t('home.today.weakestTheme', {
                theme: THEME_LABELS[weakest.theme],
                drop: Math.round(weakest.averageDrop),
              })
            : t('home.today.fallbackText')}
        </p>
        {puzzleAttempts > 0 && (
          <p className={styles.reviewMeta}>
            {t('home.today.solvedMeta', {
              solved: puzzlesSolved,
              count: puzzleAttempts,
            })}
          </p>
        )}
      </div>
      <Button variant="dark" onClick={() => navigate('/puzzles')}>
        {dueCount > 0 ? t('home.today.startReview') : t('home.today.openPuzzles')}
      </Button>
    </Card>
  );
}
