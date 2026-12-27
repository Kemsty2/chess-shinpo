import { Link, useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { cx } from '../../components/ui/cx';
import { ArrowRightIcon, ChevronRightIcon } from '../../components/ui/icons';
import type { GameOutcome } from '../../db/database';
import { t as translate, useI18n } from '../../i18n';
import {
  formatGameDate,
  formatOutcomeLabel,
  formatOutcomeLetter,
  formatTimeClass,
} from '../games/format';
import type { RecentGame } from './homeData';
import styles from './Home.module.css';

const OUTCOME_CLASS: Record<GameOutcome, string | undefined> = {
  win: styles.resultWin,
  loss: styles.resultLoss,
  draw: styles.resultDraw,
};

function statusLabelFor(item: RecentGame): string {
  if (item.analyzed) return translate('home.status.analyzed');
  if (item.analysis?.status === 'failed') return translate('home.status.analysisFailed');
  if (
    item.analysis &&
    (item.analysis.status === 'running' ||
      item.analysis.status === 'cancelled' ||
      item.analysis.status === 'pending')
  ) {
    return translate('home.status.paused');
  }
  return translate('home.status.notAnalyzed');
}

export function RecentGamesCard({
  items,
  analyzedCount,
  totalCount,
}: {
  items: RecentGame[];
  analyzedCount: number;
  totalCount: number;
}) {
  const { t } = useI18n();
  const navigate = useNavigate();

  return (
    <Card className={styles.recentCard} aria-labelledby="recent-games-heading">
      <div className={styles.sectionHead}>
        <div>
          <h2 id="recent-games-heading" className={styles.sectionTitle}>
            {t('home.recent.title')}
          </h2>
          <p className={styles.sectionSub}>
            {t('home.recent.analyzedSummary', { analyzed: analyzedCount, count: totalCount })}
          </p>
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => navigate('/games')}
          iconRight={<ArrowRightIcon />}
        >
          {t('home.recent.allGames')}
        </Button>
      </div>

      <ul className={styles.recentList} aria-label={t('home.recent.title')}>
        {items.map((item) => {
          const { game, accuracy, analyzed } = item;
          const opponent = game.userColor === 'white' ? game.black : game.white;
          const showAccuracy = analyzed && accuracy !== null;
          const meta = [
            game.opening ?? t('home.shared.openingUnknown'),
            formatTimeClass(game.timeClass),
            formatGameDate(game.endTime),
          ].join(' · ');

          return (
            <li key={game.id}>
              <Link to={`/games/${encodeURIComponent(game.id)}`} className={styles.gameRow}>
                <span
                  className={cx(styles.resultBadge, OUTCOME_CLASS[game.userOutcome])}
                  aria-label={t('home.recent.resultAria', {
                    result: formatOutcomeLabel(game.userOutcome),
                  })}
                >
                  {formatOutcomeLetter(game.userOutcome)}
                </span>
                <span className={styles.gameMain}>
                  <span className={styles.opponent}>
                    {t('home.shared.vsOpponent', { opponent: opponent.username })}
                    {opponent.rating !== null && (
                      <span className={styles.rating}>({opponent.rating})</span>
                    )}
                  </span>
                  <span className={styles.gameMeta}>{meta}</span>
                </span>
                <span className={styles.gameSide}>
                  {showAccuracy ? (
                    <>
                      <span className={styles.gameAccuracy}>{accuracy.toFixed(1)}%</span>
                      <span className={styles.gameStatus}>{t('home.recent.accuracy')}</span>
                    </>
                  ) : (
                    <span className={styles.gameStatusPill}>{statusLabelFor(item)}</span>
                  )}
                </span>
                <span className={styles.chevron} aria-hidden="true">
                  <ChevronRightIcon />
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
