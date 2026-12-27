import { Link } from 'react-router-dom';
import {
  ArrowRightIcon,
  BoardIcon,
  BookIcon,
  ProgressIcon,
  PuzzleIcon,
} from '../../components/ui/icons';
import { t as translate, useI18n } from '../../i18n';
import { formatOutcomeLabel } from '../games/format';
import { gameEntryHref } from '../games/nextStep';
import { THEME_LABELS } from '../puzzles/types';
import type { HomePracticeStats, RecentGame } from './homeData';
import styles from './HomeWidgets.module.css';

function gameHint(lastGame: RecentGame): string {
  if (lastGame.analyzed && lastGame.accuracy !== null) {
    return translate('home.quick.gameHint.analyzed', {
      accuracy: lastGame.accuracy.toFixed(1),
      outcome: formatOutcomeLabel(lastGame.game.userOutcome),
    });
  }
  if (lastGame.analysis?.status === 'failed') return translate('home.quick.gameHint.failed');
  if (lastGame.analysis) return translate('home.quick.gameHint.paused');
  return translate('home.quick.gameHint.notAnalyzed');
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
  const { t } = useI18n();
  const opponent = lastGame
    ? lastGame.game.userColor === 'white'
      ? lastGame.game.black.username
      : lastGame.game.white.username
    : null;
  const gameHref = lastGame ? gameEntryHref(lastGame.game.id, lastGame.analyzed) : '/games';

  return (
    <nav className={styles.quickNav} aria-label={t('home.quick.region')}>
      <Link to={gameHref} className={styles.quickTile}>
        <span className={styles.quickTop}>
          <span className={styles.quickIcon}>
            <BoardIcon />
          </span>
          <span className={styles.quickArrow} aria-hidden="true">
            <ArrowRightIcon />
          </span>
        </span>
        <span className={styles.kicker}>{t('home.quick.gameReview')}</span>
        <span className={styles.quickTitle}>
          {opponent ? t('home.shared.vsOpponent', { opponent }) : t('home.quick.openGames')}
        </span>
        <span className={styles.quickHint}>
          {lastGame ? gameHint(lastGame) : t('home.quick.syncHint')}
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
        <span className={styles.kicker}>{t('home.quick.puzzles')}</span>
        <span className={styles.quickTitle}>
          {stats.dueCount > 0
            ? t('home.quick.dueCount', { count: stats.dueCount })
            : puzzleCount > 0
              ? t('home.quick.allCaughtUp')
              : t('home.quick.noPuzzles')}
        </span>
        <span className={styles.quickHint}>
          {puzzleCount > 0
            ? t('home.quick.puzzleCount', { count: puzzleCount })
            : t('home.quick.unlockPuzzles')}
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
        <span className={styles.kicker}>{t('home.quick.lessons')}</span>
        <span className={styles.quickTitle}>
          {stats.weakest ? THEME_LABELS[stats.weakest.theme] : t('home.quick.noThemes')}
        </span>
        <span className={styles.quickHint}>
          {stats.weakest
            ? t('home.quick.themeHint', {
                mastery: stats.weakest.mastery,
                count: stats.themes.length,
              })
            : t('home.quick.buildLessons')}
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
        <span className={styles.kicker}>{t('home.shared.progress')}</span>
        <span className={styles.quickTitle}>
          {stats.averageAccuracy !== null ? `${stats.averageAccuracy.toFixed(1)}%` : '—'}
        </span>
        <span className={styles.quickHint}>{t('home.quick.progressHint')}</span>
      </Link>
    </nav>
  );
}
