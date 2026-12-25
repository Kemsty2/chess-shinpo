import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { PageHeader } from '../components/ui/PageHeader';
import { ArrowRightIcon } from '../components/ui/icons';
import { listPuzzles } from '../db/puzzleRepositories';
import { getGameCount, getProfile } from '../db/repositories';
import { isPuzzleDue } from '../features/puzzles/srs';
import { summarizeThemes, weakestTheme } from '../features/puzzles/summary';
import { THEME_LABELS } from '../features/puzzles/types';
import styles from './pages.module.css';

export function HomePage() {
  const navigate = useNavigate();
  const profile = useLiveQuery(async () => (await getProfile()) ?? null, []);
  const gameCount = useLiveQuery(
    async () => (profile ? getGameCount(profile.chesscomUsername) : 0),
    [profile],
  );
  const puzzleSnapshot = useLiveQuery(
    async () => ({ puzzles: await listPuzzles(), now: Date.now() }),
    [],
  );
  const puzzles = puzzleSnapshot?.puzzles;
  const count = gameCount ?? 0;
  const hasGames = Boolean(profile) && count > 0;
  const gameWord = count === 1 ? 'game' : 'games';
  const now = puzzleSnapshot?.now ?? 0;
  const reviewSummaries = puzzles ? summarizeThemes(puzzles, now) : [];
  const weakest = weakestTheme(reviewSummaries);
  const dueCount = puzzles ? puzzles.filter((puzzle) => isPuzzleDue(puzzle, now)).length : 0;

  return (
    <div className={styles.page}>
      <PageHeader
        overline="Chess study"
        title="Welcome to Chess Shinpo"
        description="Review your chess.com games, see where you lost ground, and practice the exact positions you got wrong."
      />

      <Card variant="ink" className={styles.heroCard} role="region" aria-label="Library overview">
        <span className={styles.overlineOnInk}>{profile ? 'Your library' : 'Get started'}</span>
        <h2 className={styles.heroTitle}>
          {hasGames
            ? `${count} ${gameWord} ready to explore.`
            : profile
              ? 'Your library is ready for its first game.'
              : 'Turn your last game into your next lesson.'}
        </h2>
        <p className={styles.heroText}>
          {hasGames
            ? 'Open your library to replay games, analyze them locally with Stockfish, review the mistakes that swung the game, and drill the exact positions you got wrong.'
            : 'Sync your public chess.com games, analyze them locally with Stockfish, and review your mistakes move by move.'}
        </p>
        <div className={styles.heroActions}>
          <Button
            variant="accent"
            onClick={() => navigate('/games')}
            iconRight={<ArrowRightIcon />}
          >
            {hasGames ? 'Browse games' : 'Go to games'}
          </Button>
        </div>
      </Card>

      {puzzles && puzzles.length > 0 && (
        <Card variant="coral" className={styles.reviewCard} aria-label="Today's review">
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
          </div>
          <Button variant="dark" onClick={() => navigate('/puzzles')}>
            {dueCount > 0 ? 'Start due review' : 'Open puzzles'}
          </Button>
        </Card>
      )}
    </div>
  );
}
