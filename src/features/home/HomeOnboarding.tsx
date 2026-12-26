import { Link, useNavigate } from 'react-router-dom';
import { Card } from '../../components/ui/Card';
import { analyzeLatestHref, pickAnalyzeTarget } from '../games/nextStep';
import { ImportPanel } from '../import/ImportPanel';
import { profileHandleLabel } from '../settings/profileHandle';
import { OnboardingFeatures } from './OnboardingFeatures';
import { TodayReviewCard } from './TodayReviewCard';
import { buildHomePracticeStats, type HomeSnapshot } from './homeData';
import styles from './Home.module.css';

export interface HomeOnboardingProps {
  snapshot: HomeSnapshot;
  importCompleted: boolean;
  onImportingChange: (syncing: boolean) => void;
  onImportCompleted: () => void;
  onContinue: () => void;
}

export function HomeOnboarding({
  snapshot,
  importCompleted,
  onImportingChange,
  onImportCompleted,
  onContinue,
}: HomeOnboardingProps) {
  const navigate = useNavigate();
  const stats = buildHomePracticeStats(snapshot);
  const profile = snapshot.profile;
  const handleLabel = profileHandleLabel(profile);
  const syncedHandles: string[] = [];
  if (profile) {
    if (profile.chesscomUsername !== '' && profile.lastSyncedAt !== null) {
      syncedHandles.push(`@${profile.chesscomUsername}`);
    }
    if (
      profile.lichessUsername !== undefined &&
      profile.lichessUsername !== '' &&
      (profile.lichessLastSyncedAt ?? null) !== null
    ) {
      syncedHandles.push(`@${profile.lichessUsername}`);
    }
  }
  const syncedWithNoGames = syncedHandles.length > 0;
  // A zero-result import keeps importCompleted false so this guidance stays visible.
  const showEmptyNotice = syncedWithNoGames && snapshot.games.length === 0 && !importCompleted;
  const analyzeTarget = pickAnalyzeTarget({
    games: snapshot.games,
    analyses: snapshot.analyses,
  });

  return (
    <>
      <Card variant="ink" className={styles.heroCard} role="region" aria-label="Get started">
        <span className={styles.overlineOnInk}>Get started</span>
        <h2 className={styles.heroTitle}>
          {handleLabel
            ? 'Your library is ready for its first game.'
            : 'Turn your last game into your next lesson.'}
        </h2>
        <p className={styles.heroText}>
          {handleLabel
            ? 'Import your public chess.com or Lichess games, or add a PGN export, to start reviewing them. Stockfish analyzes every move locally and turns your mistakes into practice.'
            : 'Import your public chess.com or Lichess games, or a PGN export, analyze them locally with Stockfish, and review your mistakes move by move.'}
        </p>
      </Card>

      {showEmptyNotice && (
        <p className={styles.emptyNotice} role="status">
          No public standard games were found for {syncedHandles.join(' & ')} yet. Try a wider range
          or another import source below.
        </p>
      )}

      <Card className={styles.connectCard} aria-labelledby="import-games-heading">
        <div className={styles.connectCopy}>
          <span className={styles.kicker}>Step 1 · Import</span>
          <h2 id="import-games-heading" className={styles.sectionTitle}>
            Import your games
          </h2>
          <p className={styles.sectionText}>
            Sync public chess.com or Lichess games, or import a PGN export. No password or login
            needed — games are stored in this browser.
          </p>
        </div>
        <ImportPanel
          profile={profile}
          variant="onboarding"
          analyzeGameId={analyzeTarget?.gameId ?? null}
          browseLabel="Go to dashboard"
          onOpenGame={(gameId) => navigate(analyzeLatestHref(gameId))}
          onBrowseLibrary={snapshot.games.length > 0 ? onContinue : undefined}
          onImported={onImportCompleted}
          onBusyChange={onImportingChange}
        />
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
              <h3 className={styles.stepTitle}>Import</h3>
              <p className={styles.stepText}>
                Connect chess.com or Lichess, or import a PGN export from any chess app.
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
              {snapshot.puzzles.length > 0 && (
                <Link to="/lessons" className={styles.stepLink}>
                  Browse theme lessons →
                </Link>
              )}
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
