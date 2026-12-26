import { useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ArrowRightIcon } from '../../components/ui/icons';
import { TodayReviewCard } from './TodayReviewCard';
import { OnboardingFeatures } from './OnboardingFeatures';
import { buildHomePracticeStats, type HomeSnapshot } from './homeData';
import styles from './Home.module.css';

export function HomeOnboarding({ snapshot }: { snapshot: HomeSnapshot }) {
  const navigate = useNavigate();
  const stats = buildHomePracticeStats(snapshot);
  const hasProfile = Boolean(snapshot.profile);

  return (
    <>
      <Card variant="ink" className={styles.heroCard} role="region" aria-label="Get started">
        <span className={styles.overlineOnInk}>Get started</span>
        <h2 className={styles.heroTitle}>
          {hasProfile
            ? 'Your library is ready for its first game.'
            : 'Turn your last game into your next lesson.'}
        </h2>
        <p className={styles.heroText}>
          {hasProfile
            ? 'Sync your public chess.com games to start reviewing them. Stockfish will analyze every move locally and turn your mistakes into practice.'
            : 'Sync your public chess.com games, analyze them locally with Stockfish, and review your mistakes move by move.'}
        </p>
        <div className={styles.heroActions}>
          <Button
            variant="accent"
            onClick={() => navigate('/games')}
            iconRight={<ArrowRightIcon />}
          >
            Go to games
          </Button>
        </div>
      </Card>

      <Card className={styles.stepsCard} aria-labelledby="how-it-works-heading">
        <h2 id="how-it-works-heading" className={styles.sectionTitle}>
          How it works
        </h2>
        <ol className={styles.stepsList}>
          <li className={styles.stepItem}>
            <span className={styles.stepNumber} aria-hidden="true">
              1
            </span>
            <div>
              <h3 className={styles.stepTitle}>Sync</h3>
              <p className={styles.stepText}>
                Connect your public chess.com username and import recent games.
              </p>
            </div>
          </li>
          <li className={styles.stepItem}>
            <span className={styles.stepNumber} aria-hidden="true">
              2
            </span>
            <div>
              <h3 className={styles.stepTitle}>Analyze</h3>
              <p className={styles.stepText}>
                Stockfish reviews each move locally in your browser and scores every mistake.
              </p>
            </div>
          </li>
          <li className={styles.stepItem}>
            <span className={styles.stepNumber} aria-hidden="true">
              3
            </span>
            <div>
              <h3 className={styles.stepTitle}>Practice</h3>
              <p className={styles.stepText}>
                The positions you got wrong become spaced-repetition puzzles and theme lessons.
              </p>
            </div>
          </li>
        </ol>
      </Card>

      <OnboardingFeatures />

      {snapshot.puzzles.length > 0 && (
        <TodayReviewCard
          dueCount={stats.dueCount}
          weakest={stats.weakest}
          puzzlesSolved={stats.puzzlesSolved}
          puzzleAttempts={stats.puzzleAttempts}
        />
      )}
    </>
  );
}
