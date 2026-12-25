import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Button } from '../../components/ui/Button';
import { Chip } from '../../components/ui/Chip';
import { cx } from '../../components/ui/cx';
import { EmptyState, Skeleton } from '../../components/ui/Feedback';
import { BoardIcon, ChevronRightIcon } from '../../components/ui/icons';
import { PageHeader } from '../../components/ui/PageHeader';
import { Pill } from '../../components/ui/Pill';
import type { GameEntity, GameOutcome, TimeClass } from '../../db/database';
import { getProfile, listGamesForUser } from '../../db/repositories';
import { SyncPanel } from '../import/SyncPanel';
import {
  formatGameDate,
  formatOutcomeLabel,
  formatOutcomeLetter,
  formatTimeClass,
  formatTimeControl,
} from './format';
import styles from './GamesPage.module.css';

type TimeFilter = TimeClass | 'all';
type OutcomeFilter = GameOutcome | 'all';

const TIME_FILTERS: Array<{ value: TimeFilter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'bullet', label: 'Bullet' },
  { value: 'blitz', label: 'Blitz' },
  { value: 'rapid', label: 'Rapid' },
  { value: 'daily', label: 'Daily' },
];

const OUTCOME_FILTERS: Array<{ value: OutcomeFilter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'win', label: 'Win' },
  { value: 'loss', label: 'Loss' },
  { value: 'draw', label: 'Draw' },
];

const OUTCOME_CLASS: Record<GameOutcome, string | undefined> = {
  win: styles.resultWin,
  loss: styles.resultLoss,
  draw: styles.resultDraw,
};

function GameRow({ game }: { game: GameEntity }) {
  const opponent = game.userColor === 'white' ? game.black : game.white;
  const meta = [
    game.opening ?? 'Opening unknown',
    formatTimeClass(game.timeClass),
    formatTimeControl(game.timeControl),
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <li>
      <Link to={`/games/${encodeURIComponent(game.id)}`} className={styles.gameRow}>
        <span
          className={cx(styles.resultBadge, OUTCOME_CLASS[game.userOutcome])}
          aria-label={`Result: ${formatOutcomeLabel(game.userOutcome)}`}
        >
          {formatOutcomeLetter(game.userOutcome)}
        </span>
        <span className={styles.gameMain}>
          <span className={styles.opponent}>
            vs. {opponent.username}
            {opponent.rating !== null && <span className={styles.rating}>({opponent.rating})</span>}
          </span>
          <span className={styles.meta}>{meta}</span>
        </span>
        <span className={styles.gameSide}>
          <span className={styles.date}>{formatGameDate(game.endTime)}</span>
          <span className={styles.colorTag}>
            {game.userColor === 'white' ? 'White' : 'Black'} · {game.rated ? 'Rated' : 'Casual'}
          </span>
        </span>
        <span className={styles.chevron} aria-hidden="true">
          <ChevronRightIcon />
        </span>
      </Link>
    </li>
  );
}

function LibrarySkeleton({ label }: { label: string }) {
  return (
    <div className={styles.skeletonList} role="status">
      <span className="sr-only">{label}</span>
      <Skeleton width="42%" height={14} />
      <Skeleton width="68%" height={12} />
      <Skeleton width="55%" height={12} />
    </div>
  );
}

export function GamesPage() {
  const profile = useLiveQuery(async () => (await getProfile()) ?? null, []);
  const [timeClass, setTimeClass] = useState<TimeFilter>('all');
  const [outcome, setOutcome] = useState<OutcomeFilter>('all');

  const allGames = useLiveQuery(async () => {
    if (!profile) return [];
    return listGamesForUser(profile.chesscomUsername);
  }, [profile]);

  const games = useMemo(() => {
    if (!allGames) return undefined;
    return allGames.filter(
      (game) =>
        (timeClass === 'all' || game.timeClass === timeClass) &&
        (outcome === 'all' || game.userOutcome === outcome),
    );
  }, [allGames, timeClass, outcome]);

  const filtersActive = timeClass !== 'all' || outcome !== 'all';
  const clearFilters = () => {
    setTimeClass('all');
    setOutcome('all');
  };

  return (
    <div className={styles.page}>
      <PageHeader
        overline="Library"
        title="Your games"
        description={
          profile
            ? `Public chess.com games for @${profile.chesscomUsername}. Open any game to replay it move by move.`
            : 'Import and review your chess.com games, then replay every move.'
        }
      />

      {profile === undefined ? (
        <LibrarySkeleton label="Loading library…" />
      ) : (
        <SyncPanel profile={profile} />
      )}

      {profile !== null && profile !== undefined && (
        <section className={styles.library} aria-label="Game library">
          {games === undefined ? (
            <LibrarySkeleton label="Loading games…" />
          ) : (
            <>
              <div className={styles.libraryHead}>
                <div>
                  <h2 className={styles.sectionTitle}>Saved games</h2>
                  <p className={styles.sectionSub}>
                    {games.length} {games.length === 1 ? 'game' : 'games'} shown
                  </p>
                </div>
                <Chip tone="green">Local library</Chip>
              </div>

              {(games.length > 0 || filtersActive) && (
                <div className={styles.filters}>
                  <div
                    className={styles.filterGroup}
                    role="group"
                    aria-label="Filter by time control"
                  >
                    <span className={styles.filterLabel}>Time control</span>
                    <div className={styles.pillRow}>
                      {TIME_FILTERS.map((filter) => (
                        <Pill
                          key={filter.value}
                          active={timeClass === filter.value}
                          onClick={() => setTimeClass(filter.value)}
                        >
                          {filter.label}
                        </Pill>
                      ))}
                    </div>
                  </div>
                  <div className={styles.filterGroup} role="group" aria-label="Filter by result">
                    <span className={styles.filterLabel}>Result</span>
                    <div className={styles.pillRow}>
                      {OUTCOME_FILTERS.map((filter) => (
                        <Pill
                          key={filter.value}
                          active={outcome === filter.value}
                          onClick={() => setOutcome(filter.value)}
                        >
                          {filter.label}
                        </Pill>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {games.length === 0 ? (
                filtersActive ? (
                  <EmptyState
                    icon={<BoardIcon />}
                    title="No games match these filters"
                    description="Try a different time control or result filter."
                    action={
                      <Button variant="secondary" size="sm" onClick={clearFilters}>
                        Clear filters
                      </Button>
                    }
                  />
                ) : (
                  <EmptyState
                    icon={<BoardIcon />}
                    title="No games yet"
                    description="Sync your public chess.com games above to see them here."
                  />
                )
              ) : (
                <ul className={styles.gameList}>
                  {games.map((game) => (
                    <GameRow key={game.id} game={game} />
                  ))}
                </ul>
              )}
            </>
          )}
        </section>
      )}
    </div>
  );
}
