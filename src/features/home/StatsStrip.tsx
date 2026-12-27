import { Card } from '../../components/ui/Card';
import { cx } from '../../components/ui/cx';
import { t as translate, useI18n } from '../../i18n';
import type { HomePracticeStats } from './homeData';
import styles from './HomeWidgets.module.css';

function formatPercent(value: number | null, digits = 0): string {
  if (value === null) return '—';
  return `${value.toFixed(digits)}%`;
}

function streakHint(days: number): string {
  if (days === 0) return translate('home.stats.streakHint.empty');
  if (days === 1) return translate('home.stats.streakHint.one');
  return translate('home.stats.streakHint.many');
}

function puzzleHint(stats: HomePracticeStats): string {
  if (stats.puzzleAttempts === 0) return translate('home.stats.noReviews');
  const attempts = translate('home.stats.puzzleAttempts', { count: stats.puzzleAttempts });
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
  const { t } = useI18n();
  const recentCount = Math.min(10, trendLength);

  return (
    <section className={styles.statsStrip} role="group" aria-label={t('home.stats.region')}>
      <Card variant="ink" className={cx(styles.statCard, styles.statCardInk)}>
        <span className={styles.statLabel}>{t('home.stats.accuracy')}</span>
        <span className={styles.statValue}>{formatPercent(stats.averageAccuracy, 1)}</span>
        <span className={styles.statHint}>
          {recentCount > 0
            ? t('home.stats.accuracyAverage', { count: recentCount })
            : t('home.stats.accuracyEmpty')}
        </span>
      </Card>
      <Card className={styles.statCard}>
        <span className={styles.statLabel}>{t('home.stats.blunderRate')}</span>
        <span className={styles.statValue}>{formatPercent(stats.blunderRate)}</span>
        <span className={styles.statHint}>{t('home.stats.blunderRateHint')}</span>
      </Card>
      <Card className={styles.statCard}>
        <span className={styles.statLabel}>{t('home.stats.puzzlesSolved')}</span>
        <span className={styles.statValue}>{stats.puzzlesSolved}</span>
        <span className={styles.statHint}>{puzzleHint(stats)}</span>
      </Card>
      <Card className={styles.statCard}>
        <span className={styles.statLabel}>{t('home.stats.streak')}</span>
        <span className={styles.statValue}>{stats.streakDays}</span>
        <span className={styles.statHint}>{streakHint(stats.streakDays)}</span>
      </Card>
    </section>
  );
}
