import { Card } from '../../components/ui/Card';
import { cx } from '../../components/ui/cx';
import type { HomePracticeStats } from './homeData';
import styles from './HomeWidgets.module.css';

function formatPercent(value: number | null, digits = 0): string {
  if (value === null) return '—';
  return `${value.toFixed(digits)}%`;
}

function streakHint(days: number): string {
  if (days === 0) return 'Solve or analyze today';
  if (days === 1) return 'Active day';
  return 'Consecutive active days';
}

function puzzleHint(stats: HomePracticeStats): string {
  if (stats.puzzleAttempts === 0) return 'No reviews yet';
  const attempts = `${stats.puzzleAttempts} ${stats.puzzleAttempts === 1 ? 'attempt' : 'attempts'}`;
  const rate = stats.solveRate === null ? '' : ` · ${formatPercent(stats.solveRate)}`;
  return `${attempts}${rate}`;
}

export function StatsStrip({
  stats,
  trendLength,
}: {
  stats: HomePracticeStats;
  trendLength: number;
}) {
  const recentCount = Math.min(10, trendLength);

  return (
    <section className={styles.statsStrip} role="group" aria-label="Study stats">
      <Card variant="ink" className={cx(styles.statCard, styles.statCardInk)}>
        <span className={styles.statLabel}>Accuracy</span>
        <span className={styles.statValue}>{formatPercent(stats.averageAccuracy, 1)}</span>
        <span className={styles.statHint}>
          {recentCount > 0
            ? `Average of last ${recentCount} ${recentCount === 1 ? 'game' : 'games'}`
            : 'Analyze a game to see accuracy'}
        </span>
      </Card>
      <Card className={styles.statCard}>
        <span className={styles.statLabel}>Blunder rate</span>
        <span className={styles.statValue}>{formatPercent(stats.blunderRate)}</span>
        <span className={styles.statHint}>Your moves in analyzed games</span>
      </Card>
      <Card className={styles.statCard}>
        <span className={styles.statLabel}>Puzzles solved</span>
        <span className={styles.statValue}>{stats.puzzlesSolved}</span>
        <span className={styles.statHint}>{puzzleHint(stats)}</span>
      </Card>
      <Card className={styles.statCard}>
        <span className={styles.statLabel}>Streak</span>
        <span className={styles.statValue}>{stats.streakDays}</span>
        <span className={styles.statHint}>{streakHint(stats.streakDays)}</span>
      </Card>
    </section>
  );
}
