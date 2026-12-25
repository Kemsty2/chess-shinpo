import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Skeleton } from '../components/ui/Feedback';
import { PageHeader } from '../components/ui/PageHeader';
import { ArrowRightIcon } from '../components/ui/icons';
import { LastGameCard } from '../features/home/LastGameCard';
import { RecentGamesCard } from '../features/home/RecentGamesCard';
import { TodayReviewCard } from '../features/home/TodayReviewCard';
import {
  buildHomePracticeStats,
  buildLastGameInsight,
  buildRecentGames,
  loadHomeSnapshot,
  type HomePracticeStats,
  type HomeSnapshot,
  type RecentGame,
  type LastGameInsight,
} from '../features/home/homeData';
import styles from '../features/home/Home.module.css';

function Onboarding({
  hasProfile,
  stats,
  puzzles,
}: {
  hasProfile: boolean;
  stats: HomePracticeStats;
  puzzles: HomeSnapshot['puzzles'];
}) {
  const navigate = useNavigate();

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

      {puzzles.length > 0 && (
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

function Dashboard({
  snapshot,
  recent,
  insight,
  stats,
}: {
  snapshot: HomeSnapshot;
  recent: RecentGame[];
  insight: LastGameInsight | null;
  stats: HomePracticeStats;
}) {
  const navigate = useNavigate();
  const gameWord = stats.totalGames === 1 ? 'game' : 'games';

  return (
    <>
      {insight && <LastGameCard insight={insight} />}

      <div className={styles.homeGrid}>
        <RecentGamesCard items={recent} />

        <div className={styles.homeSide}>
          {snapshot.puzzles.length > 0 ? (
            <TodayReviewCard
              dueCount={stats.dueCount}
              weakest={stats.weakest}
              puzzlesSolved={stats.puzzlesSolved}
              puzzleAttempts={stats.puzzleAttempts}
            />
          ) : (
            <Card className={styles.startCard} aria-labelledby="start-practice-heading">
              <span className={styles.kicker}>Practice</span>
              <h2 id="start-practice-heading" className={styles.sectionTitle}>
                No puzzles yet
              </h2>
              <p className={styles.sectionText}>
                Analyze a game to turn your mistakes into puzzles you can drill.
              </p>
              <div className={styles.cardActions}>
                <Button variant="secondary" onClick={() => navigate('/games')}>
                  Open games
                </Button>
              </div>
            </Card>
          )}

          <div className={styles.statGrid} role="group" aria-label="Study stats">
            <Card className={styles.statCard}>
              <span className={styles.statLabel}>Streak</span>
              <span className={styles.statValue}>{stats.streakDays}</span>
              <span className={styles.statHint}>
                {stats.streakDays === 0
                  ? 'Solve or analyze today'
                  : stats.streakDays === 1
                    ? 'Active day'
                    : 'Consecutive active days'}
              </span>
            </Card>
            <Card className={styles.statCard}>
              <span className={styles.statLabel}>Analyzed</span>
              <span className={styles.statValue}>{stats.analyzedGames}</span>
              <span className={styles.statHint}>
                of {stats.totalGames} {gameWord} analyzed
              </span>
            </Card>
          </div>
        </div>
      </div>
    </>
  );
}

function HomeContent({ snapshot }: { snapshot: HomeSnapshot }) {
  const recent = buildRecentGames(snapshot.games, snapshot.analyses);
  const insight = buildLastGameInsight(recent[0] ?? null, snapshot.analyses, snapshot.games);
  const stats = buildHomePracticeStats(snapshot);
  const hasGames = Boolean(snapshot.profile) && snapshot.games.length > 0;

  if (!hasGames) {
    return (
      <Onboarding hasProfile={Boolean(snapshot.profile)} stats={stats} puzzles={snapshot.puzzles} />
    );
  }

  return <Dashboard snapshot={snapshot} recent={recent} insight={insight} stats={stats} />;
}

export function HomePage() {
  const snapshot = useLiveQuery(async () => loadHomeSnapshot(), []);
  const profile = snapshot?.profile ?? null;
  const title = profile ? `Welcome back, @${profile.chesscomUsername}` : 'Welcome to Chess Shinpo';
  const description = profile
    ? 'Review your latest game, clear today’s puzzles, and keep your study streak alive.'
    : 'Review your chess.com games, see where you lost ground, and practice the exact positions you got wrong.';

  return (
    <div className={styles.page}>
      <PageHeader overline="Chess study" title={title} description={description} />
      {snapshot === undefined ? (
        <div className={styles.loadingBlock} role="status">
          <Skeleton width="100%" height={220} />
          <Skeleton width="55%" height={18} />
          <Skeleton width="100%" height={160} />
          <span className="sr-only">Loading home…</span>
        </div>
      ) : (
        <HomeContent snapshot={snapshot} />
      )}
    </div>
  );
}
