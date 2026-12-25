import { useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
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
  const navigate = useNavigate();

  return (
    <Card variant="coral" className={styles.reviewCard} role="region" aria-label="Today's review">
      <div className={styles.reviewCopy}>
        <span className={styles.kickerOnCoral}>Today&apos;s review</span>
        <h2 className={styles.reviewTitle}>
          {dueCount > 0
            ? `${dueCount} ${dueCount === 1 ? 'puzzle' : 'puzzles'} due`
            : "You're caught up"}
        </h2>
        <p className={styles.reviewText}>
          {weakest
            ? `Weakest theme: ${THEME_LABELS[weakest.theme]} · ${Math.round(weakest.averageDrop)}% average loss.`
            : 'Review your mistakes from recent games.'}
        </p>
        {puzzleAttempts > 0 && (
          <p className={styles.reviewMeta}>
            Solved {puzzlesSolved} of {puzzleAttempts} review{' '}
            {puzzleAttempts === 1 ? 'attempt' : 'attempts'}.
          </p>
        )}
      </div>
      <Button variant="dark" onClick={() => navigate('/puzzles')}>
        {dueCount > 0 ? 'Start due review' : 'Open puzzles'}
      </Button>
    </Card>
  );
}
