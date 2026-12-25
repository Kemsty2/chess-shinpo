import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Button } from '../../components/ui/Button';
import { Chip } from '../../components/ui/Chip';
import { cx } from '../../components/ui/cx';
import { EmptyState, Skeleton } from '../../components/ui/Feedback';
import { BoardIcon, ChevronRightIcon, SearchIcon } from '../../components/ui/icons';
import { PageHeader } from '../../components/ui/PageHeader';
import { Pagination } from '../../components/ui/Pagination';
import { Pill } from '../../components/ui/Pill';
import type { GameEntity, GameOutcome, TimeClass } from '../../db/database';
import { getProfile, listGamesForUser } from '../../db/repositories';
import { SyncPanel } from '../import/SyncPanel';
import { filterGames } from './filterGames';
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

const PAGE_SIZE_OPTIONS = [10, 25, 50, 100] as const;
type PageSize = (typeof PAGE_SIZE_OPTIONS)[number];
const DEFAULT_PAGE_SIZE: PageSize = 10;

function formatGameRange(start: number, end: number, total: number): string {
  if (total === 0) return '0 games shown';
  if (total === 1) return 'Showing 1 of 1 game';
  return `Showing ${start}–${end} of ${total} games`;
}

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
  const [search, setSearch] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSize>(DEFAULT_PAGE_SIZE);

  const allGames = useLiveQuery(async () => {
    if (!profile) return [];
    return listGamesForUser(profile.chesscomUsername);
  }, [profile]);

  const games = useMemo(() => {
    if (!allGames) return undefined;
    return filterGames(allGames, { search, timeClass, outcome, fromDate, toDate });
  }, [allGames, timeClass, outcome, search, fromDate, toDate]);

  const filtersActive =
    timeClass !== 'all' ||
    outcome !== 'all' ||
    search.trim() !== '' ||
    fromDate !== '' ||
    toDate !== '';
  const totalGames = games?.length ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalGames / pageSize));
  const currentPage = Math.min(page, totalPages);
  const visibleGames = games
    ? games.slice((currentPage - 1) * pageSize, currentPage * pageSize)
    : [];
  const rangeStart = totalGames > 0 ? (currentPage - 1) * pageSize + 1 : 0;
  const rangeEnd = Math.min(currentPage * pageSize, totalGames);
  const summary = formatGameRange(rangeStart, rangeEnd, totalGames);

  const clearFilters = () => {
    setTimeClass('all');
    setOutcome('all');
    setSearch('');
    setFromDate('');
    setToDate('');
    setPage(1);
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
                  <p className={styles.sectionSub}>{summary}</p>
                </div>
                <div className={styles.libraryTools}>
                  {games.length > 0 && (
                    <label className={styles.pageSizeField} htmlFor="games-page-size">
                      <span className={styles.pageSizeLabel}>Per page</span>
                      <select
                        id="games-page-size"
                        className={styles.pageSizeSelect}
                        value={pageSize}
                        onChange={(event) => {
                          setPageSize(Number(event.target.value) as PageSize);
                          setPage(1);
                        }}
                      >
                        {PAGE_SIZE_OPTIONS.map((size) => (
                          <option key={size} value={size}>
                            {size}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  <Chip tone="green">Local library</Chip>
                </div>
              </div>

              {(games.length > 0 || filtersActive) && (
                <div className={styles.filters}>
                  <div className={cx(styles.filterGroup, styles.searchGroup)}>
                    <label htmlFor="game-search" className={styles.filterLabel}>
                      Search
                    </label>
                    <div className={styles.searchBox}>
                      <SearchIcon aria-hidden="true" />
                      <input
                        id="game-search"
                        type="search"
                        className={styles.searchInput}
                        value={search}
                        onChange={(event) => {
                          setSearch(event.target.value);
                          setPage(1);
                        }}
                        placeholder="Opponent, opening or ECO"
                        autoComplete="off"
                        spellCheck={false}
                      />
                    </div>
                  </div>

                  <div className={styles.filterGroup}>
                    <span id="date-range-label" className={styles.filterLabel}>
                      Date range
                    </span>
                    <div className={styles.dateRow} role="group" aria-labelledby="date-range-label">
                      <label className={styles.dateField}>
                        <span className={styles.dateLabel}>From</span>
                        <input
                          type="date"
                          className={styles.dateInput}
                          value={fromDate}
                          onChange={(event) => {
                            setFromDate(event.target.value);
                            setPage(1);
                          }}
                        />
                      </label>
                      <label className={styles.dateField}>
                        <span className={styles.dateLabel}>To</span>
                        <input
                          type="date"
                          className={styles.dateInput}
                          value={toDate}
                          onChange={(event) => {
                            setToDate(event.target.value);
                            setPage(1);
                          }}
                        />
                      </label>
                    </div>
                  </div>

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
                          onClick={() => {
                            setTimeClass(filter.value);
                            setPage(1);
                          }}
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
                          onClick={() => {
                            setOutcome(filter.value);
                            setPage(1);
                          }}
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
                    description="Try adjusting your search, date range, time control or result filters."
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
                <>
                  <ul className={styles.gameList} aria-label="Saved games">
                    {visibleGames.map((game) => (
                      <GameRow key={game.id} game={game} />
                    ))}
                  </ul>
                  <Pagination
                    page={currentPage}
                    totalPages={totalPages}
                    onPageChange={setPage}
                    label="Saved games pages"
                  />
                </>
              )}
            </>
          )}
        </section>
      )}
    </div>
  );
}
