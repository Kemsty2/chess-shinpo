import { useLiveQuery } from 'dexie-react-hooks';
import { Skeleton } from '../components/ui/Feedback';
import { PageHeader } from '../components/ui/PageHeader';
import { HomeDashboard } from '../features/home/HomeDashboard';
import { HomeOnboarding } from '../features/home/HomeOnboarding';
import { loadHomeSnapshot } from '../features/home/homeData';
import styles from '../features/home/Home.module.css';

export function HomePage() {
  const snapshot = useLiveQuery(async () => loadHomeSnapshot(), []);
  const profile = snapshot?.profile ?? null;
  const title = profile ? `Welcome back, @${profile.chesscomUsername}` : 'Welcome to Chess Shinpo';
  const description = profile
    ? 'Review your latest game, clear today’s puzzles, and keep your study streak alive.'
    : 'Review your chess.com games, see where you lost ground, and practice the exact positions you got wrong.';
  const hasGames = Boolean(snapshot?.profile) && (snapshot?.games.length ?? 0) > 0;

  return (
    <div className={styles.page}>
      <PageHeader overline="Chess study" title={title} description={description} />
      {snapshot === undefined ? (
        <div className={styles.loadingBlock} role="status">
          <div className={styles.loadingHeroRow}>
            <Skeleton width="100%" height={260} />
            <Skeleton width="100%" height={260} />
          </div>
          <div className={styles.loadingStatsRow}>
            <Skeleton width="100%" height={100} />
            <Skeleton width="100%" height={100} />
            <Skeleton width="100%" height={100} />
            <Skeleton width="100%" height={100} />
          </div>
          <Skeleton width="100%" height={160} />
          <span className="sr-only">Loading home…</span>
        </div>
      ) : hasGames ? (
        <HomeDashboard snapshot={snapshot} />
      ) : (
        <HomeOnboarding snapshot={snapshot} />
      )}
    </div>
  );
}
