import { useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { useI18n } from '../../i18n';
import { pickNextStep } from '../games/nextStep';
import { buildAccuracyTrend, buildRecentActivity } from '../progress/stats';
import { ActivityCard } from './ActivityCard';
import { AccuracyTrendCard } from './AccuracyTrendCard';
import { DailyPuzzleCard } from './DailyPuzzleCard';
import { KeepDataCard } from './KeepDataCard';
import { LastGameCard } from './LastGameCard';
import { QuickActions } from './QuickActions';
import { RecentGamesCard } from './RecentGamesCard';
import { StatsStrip } from './StatsStrip';
import { ThemeMasteryCard } from './ThemeMasteryCard';
import { TodayReviewCard } from './TodayReviewCard';
import {
  buildHomePracticeStats,
  buildLastGameInsight,
  buildRecentGames,
  pickDailyPuzzle,
  type HomeSnapshot,
} from './homeData';
import styles from './Home.module.css';

export function HomeDashboard({ snapshot }: { snapshot: HomeSnapshot }) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const recent = buildRecentGames(snapshot.games, snapshot.analyses);
  const insight = buildLastGameInsight(recent[0] ?? null, snapshot.analyses, snapshot.games);
  const stats = buildHomePracticeStats(snapshot);
  const trend = buildAccuracyTrend(snapshot.analyses, snapshot.games);
  const activity = buildRecentActivity(snapshot.analyses, snapshot.games, snapshot.events, 4);
  const dailyPuzzle = pickDailyPuzzle(snapshot.puzzles, snapshot.now);
  const hasPuzzles = snapshot.puzzles.length > 0;
  const nextStep = pickNextStep({
    hasProfile: snapshot.profile !== null,
    games: snapshot.games,
    analyses: snapshot.analyses,
  });

  return (
    <>
      <div className={styles.heroRow}>
        {insight && <LastGameCard insight={insight} />}

        {hasPuzzles ? (
          <TodayReviewCard
            dueCount={stats.dueCount}
            weakest={stats.weakest}
            puzzlesSolved={stats.puzzlesSolved}
            puzzleAttempts={stats.puzzleAttempts}
          />
        ) : (
          <Card className={styles.startCard} aria-labelledby="start-practice-heading">
            <div>
              <span className={styles.kicker}>{t('home.dashboard.practiceKicker')}</span>
              <h2 id="start-practice-heading" className={styles.sectionTitle}>
                {t('home.dashboard.noPuzzlesTitle')}
              </h2>
              <p className={styles.sectionText}>
                {nextStep.status === 'analyze'
                  ? t('home.dashboard.noPuzzlesAnalyze')
                  : t('home.dashboard.noPuzzlesReview')}
              </p>
            </div>
            <div className={styles.cardActions}>
              <Button variant="secondary" onClick={() => navigate(nextStep.href)}>
                {nextStep.actionLabel}
              </Button>
            </div>
          </Card>
        )}
      </div>

      <StatsStrip stats={stats} trendLength={trend.length} />

      <QuickActions
        lastGame={recent[0] ?? null}
        stats={stats}
        puzzleCount={snapshot.puzzles.length}
      />

      <div className={styles.homeGrid}>
        <div className={styles.homeMain}>
          {trend.length > 0 && <AccuracyTrendCard points={trend.slice(-10)} />}
          <RecentGamesCard
            items={recent}
            analyzedCount={stats.analyzedGames}
            totalCount={stats.totalGames}
          />
        </div>

        <div className={styles.homeSide}>
          {dailyPuzzle && <DailyPuzzleCard daily={dailyPuzzle} />}
          {stats.weakest && <ThemeMasteryCard themes={stats.themes} weakest={stats.weakest} />}
          <ActivityCard items={activity} />
        </div>
      </div>

      <KeepDataCard />
    </>
  );
}
