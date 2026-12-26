import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Skeleton } from '../components/ui/Feedback';
import { PageHeader } from '../components/ui/PageHeader';
import { HomeDashboard } from '../features/home/HomeDashboard';
import { HomeOnboarding } from '../features/home/HomeOnboarding';
import { loadHomeSnapshot } from '../features/home/homeData';
import { profileHandleLabel } from '../features/settings/profileHandle';
import styles from '../features/home/Home.module.css';

export function HomePage() {
  const snapshot = useLiveQuery(async () => loadHomeSnapshot(), []);
  const [importing, setImporting] = useState(false);
  const [importCompleted, setImportCompleted] = useState(false);
  const profile = snapshot?.profile ?? null;
  const handleLabel = profileHandleLabel(profile);
  const hasGames = (snapshot?.games.length ?? 0) > 0;
  const title =
    hasGames && handleLabel
      ? `Welcome back, ${handleLabel}`
      : hasGames
        ? 'Welcome back'
        : 'Welcome to Chess Shinpo';
  const description = hasGames
    ? 'Review your latest game, clear today’s puzzles, and keep your study streak alive.'
    : 'Import your games from chess.com, Lichess or PGN files, see where you lost ground, and practice the exact positions you got wrong.';
  const showOnboarding = snapshot !== undefined && (!hasGames || importing || importCompleted);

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
      ) : showOnboarding ? (
        <HomeOnboarding
          snapshot={snapshot}
          importCompleted={importCompleted}
          onImportingChange={setImporting}
          onImportCompleted={() => setImportCompleted(true)}
          onContinue={() => setImportCompleted(false)}
        />
      ) : (
        <HomeDashboard snapshot={snapshot} />
      )}
    </div>
  );
}
