import { Link } from 'react-router-dom';
import {
  ArrowRightIcon,
  BoardIcon,
  BookIcon,
  ProgressIcon,
  PuzzleIcon,
} from '../../components/ui/icons';
import { formatOutcomeLabel } from '../games/format';
import { analyzeLatestHref } from '../games/nextStep';
import { THEME_LABELS } from '../puzzles/types';
import type { HomePracticeStats, RecentGame } from './homeData';
import styles from './HomeWidgets.module.css';

function gameHint(lastGame: RecentGame): string {
  if (lastGame.analyzed && lastGame.accuracy !== null) {
    return `${lastGame.accuracy.toFixed(1)}% accuracy · ${formatOutcomeLabel(lastGame.game.userOutcome)}`;
  }
  if (lastGame.analysis?.status === 'failed') return 'Analysis failed — retry from games';
  if (lastGame.analysis) return 'Analysis paused — resume from games';
  return 'Not analyzed yet';
}

export function QuickActions({
  lastGame,
  stats,
  puzzleCount,
}: {
  lastGame: RecentGame | null;
  stats: HomePracticeStats;
  puzzleCount: number;
}) {
  const opponent = lastGame
    ? lastGame.game.userColor === 'white'
      ? lastGame.game.black.username
      : lastGame.game.white.username
    : null;
  const gameHref = lastGame
    ? lastGame.analyzed
      ? `/games/${encodeURIComponent(lastGame.game.id)}`
      : analyzeLatestHref(lastGame.game.id)
    : '/games';

  return (
    <nav className={styles.quickNav} aria-label="Quick actions">
      <Link to={gameHref} className={styles.quickTile}>
        <span className={styles.quickTop}>
          <span className={styles.quickIcon}>
            <BoardIcon />
          </span>
          <span className={styles.quickArrow} aria-hidden="true">
            <ArrowRightIcon />
          </span>
        </span>
        <span className={styles.kicker}>Game review</span>
        <span className={styles.quickTitle}>{opponent ? `vs. ${opponent}` : 'Open games'}</span>
        <span className={styles.quickHint}>
          {lastGame ? gameHint(lastGame) : 'Sync and review your chess.com games'}
        </span>
      </Link>

      <Link to="/puzzles" className={styles.quickTile}>
        <span className={styles.quickTop}>
          <span className={styles.quickIcon}>
            <PuzzleIcon />
          </span>
          <span className={styles.quickArrow} aria-hidden="true">
            <ArrowRightIcon />
          </span>
        </span>
        <span className={styles.kicker}>Puzzles</span>
        <span className={styles.quickTitle}>
          {stats.dueCount > 0
            ? `${stats.dueCount} due`
            : puzzleCount > 0
              ? 'All caught up'
              : 'No puzzles yet'}
        </span>
        <span className={styles.quickHint}>
          {puzzleCount > 0
            ? `${puzzleCount} ${puzzleCount === 1 ? 'puzzle' : 'puzzles'} from your games`
            : 'Analyze a game to unlock puzzles'}
        </span>
      </Link>

      <Link to="/lessons" className={styles.quickTile}>
        <span className={styles.quickTop}>
          <span className={styles.quickIcon}>
            <BookIcon />
          </span>
          <span className={styles.quickArrow} aria-hidden="true">
            <ArrowRightIcon />
          </span>
        </span>
        <span className={styles.kicker}>Lessons</span>
        <span className={styles.quickTitle}>
          {stats.weakest ? THEME_LABELS[stats.weakest.theme] : 'No themes yet'}
        </span>
        <span className={styles.quickHint}>
          {stats.weakest
            ? `${stats.weakest.mastery}% mastery · ${stats.themes.length} ${
                stats.themes.length === 1 ? 'theme' : 'themes'
              }`
            : 'Analyze mistakes to build theme lessons'}
        </span>
      </Link>

      <Link to="/progress" className={styles.quickTile}>
        <span className={styles.quickTop}>
          <span className={styles.quickIcon}>
            <ProgressIcon />
          </span>
          <span className={styles.quickArrow} aria-hidden="true">
            <ArrowRightIcon />
          </span>
        </span>
        <span className={styles.kicker}>Progress</span>
        <span className={styles.quickTitle}>
          {stats.averageAccuracy !== null ? `${stats.averageAccuracy.toFixed(1)}%` : '—'}
        </span>
        <span className={styles.quickHint}>Accuracy trend, phases &amp; study stats</span>
      </Link>
    </nav>
  );
}
