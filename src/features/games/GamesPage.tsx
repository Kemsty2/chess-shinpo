import { memo, useCallback, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Button } from '../../components/ui/Button';
import { cx } from '../../components/ui/cx';
import { EmptyState, Skeleton } from '../../components/ui/Feedback';
import { BoardIcon, ChevronRightIcon, FilterIcon, SearchIcon } from '../../components/ui/icons';
import { PageHeader } from '../../components/ui/PageHeader';
import { Pagination } from '../../components/ui/Pagination';
import { Pill } from '../../components/ui/Pill';
import type { AnalysisEntity, GameEntity, GameOutcome, TimeClass } from '../../db/database';
import { listAnalyses } from '../../db/analysisRepositories';
import { getProfile, listLibraryGames } from '../../db/repositories';
import { useI18n, type TranslationKey } from '../../i18n';
import { useBatchAnalysis } from '../analysis/batchAnalysisContext';
import { analysisStatusLabel } from '../analysis/status';
import { DEFAULT_ANALYSIS_DEPTH } from '../analysis/types';
import { ImportPanel } from '../import/ImportPanel';
import { ANALYSIS_DEPTH_OPTIONS } from '../settings/model';
import { profileHandleLabel } from '../settings/profileHandle';
import { useSettings } from '../settings/useSettings';
import { BatchAnalysisPanel } from './BatchAnalysisPanel';
import { filterGames, type AnalysisFilter } from './filterGames';
import {
  formatGameDate,
  formatOutcomeLabel,
  formatOutcomeLetter,
  formatTimeClass,
  formatTimeControl,
} from './format';
import { analyzeLatestHref, pickAnalyzeTarget } from './nextStep';
import styles from './GamesPage.module.css';

type TimeFilter = TimeClass | 'all';
type OutcomeFilter = GameOutcome | 'all';

const ANALYSIS_FILTERS: Array<{ value: AnalysisFilter; labelKey: TranslationKey }> = [
  { value: 'all', labelKey: 'games.library.filterAll' },
  { value: 'analyzed', labelKey: 'games.library.filterAnalyzed' },
  { value: 'unanalyzed', labelKey: 'games.library.filterNotAnalyzed' },
];

const TIME_FILTERS: Array<{ value: TimeFilter; labelKey: TranslationKey }> = [
  { value: 'all', labelKey: 'games.library.filterAll' },
  { value: 'bullet', labelKey: 'games.format.timeClass.bullet' },
  { value: 'blitz', labelKey: 'games.format.timeClass.blitz' },
  { value: 'rapid', labelKey: 'games.format.timeClass.rapid' },
  { value: 'daily', labelKey: 'games.format.timeClass.daily' },
];

const OUTCOME_FILTERS: Array<{ value: OutcomeFilter; labelKey: TranslationKey }> = [
  { value: 'all', labelKey: 'games.library.filterAll' },
  { value: 'win', labelKey: 'games.format.outcome.label.win' },
  { value: 'loss', labelKey: 'games.format.outcome.label.loss' },
  { value: 'draw', labelKey: 'games.format.outcome.label.draw' },
];

const OUTCOME_CLASS: Record<GameOutcome, string | undefined> = {
  win: styles.resultWin,
  loss: styles.resultLoss,
  draw: styles.resultDraw,
};

const PAGE_SIZE_OPTIONS = [10, 25, 50, 100] as const;
type PageSize = (typeof PAGE_SIZE_OPTIONS)[number];
const DEFAULT_PAGE_SIZE: PageSize = 10;

type Translate = (key: TranslationKey, params?: Record<string, string | number>) => string;

function formatGameRange(start: number, end: number, total: number, t: Translate): string {
  if (total === 0) return t('games.library.range.empty');
  if (total === 1) return t('games.library.range.one');
  return t('games.library.range.many', { start, end, total });
}

interface GameRowProps {
  game: GameEntity;
  analysis: AnalysisEntity | undefined;
  activelyAnalyzing: boolean;
  selectionMode: boolean;
  selected: boolean;
  selectionDisabled: boolean;
  onToggleSelected: (gameId: string) => void;
}

const GameRow = memo(function GameRow({
  game,
  analysis,
  activelyAnalyzing,
  selectionMode,
  selected,
  selectionDisabled,
  onToggleSelected,
}: GameRowProps) {
  const { t } = useI18n();
  const opponent = game.userColor === 'white' ? game.black : game.white;
  const meta = [
    game.opening ?? t('games.common.openingUnknown'),
    formatTimeClass(game.timeClass),
    formatTimeControl(game.timeControl),
  ]
    .filter(Boolean)
    .join(' · ');
  const statusLabel = analysisStatusLabel(analysis, { active: activelyAnalyzing });
  const completed = analysis?.status === 'done' && analysis.analyzedMoves >= analysis.totalMoves;
  const statusClass = completed
    ? styles.analysisDone
    : analysis?.status === 'failed'
      ? styles.analysisFailed
      : analysis?.status === 'running' && activelyAnalyzing
        ? styles.analysisRunning
        : undefined;
  const colorLabel =
    game.userColor === 'white' ? t('common.colors.white') : t('common.colors.black');

  return (
    <li className={cx(styles.gameListItem, selected && styles.gameItemSelected)}>
      {selectionMode && (
        <label className={styles.selectCell}>
          <input
            type="checkbox"
            checked={selected}
            disabled={selectionDisabled}
            onChange={() => onToggleSelected(game.id)}
            aria-label={t('games.library.selectGameLabel', {
              opponent: opponent.username,
              color: colorLabel,
              date: formatGameDate(game.endTime),
            })}
          />
        </label>
      )}
      <Link to={`/games/${encodeURIComponent(game.id)}`} className={styles.gameRow}>
        <span
          className={cx(styles.resultBadge, OUTCOME_CLASS[game.userOutcome])}
          aria-label={t('games.library.resultLabel', {
            outcome: formatOutcomeLabel(game.userOutcome),
          })}
        >
          {formatOutcomeLetter(game.userOutcome)}
        </span>
        <span className={styles.gameMain}>
          <span className={styles.opponent}>
            {t('games.common.vs', { opponent: opponent.username })}
            {opponent.rating !== null && <span className={styles.rating}>({opponent.rating})</span>}
          </span>
          <span className={styles.meta}>{meta}</span>
        </span>
        <span className={styles.gameSide}>
          <span className={styles.date}>{formatGameDate(game.endTime)}</span>
          <span className={styles.colorTag}>
            {t('games.library.colorAndRated', {
              color: colorLabel,
              rated: game.rated ? t('games.common.rated') : t('games.common.casual'),
            })}
          </span>
          <span className={cx(styles.analysisTag, statusClass)}>{statusLabel}</span>
        </span>
        <span className={styles.chevron} aria-hidden="true">
          <ChevronRightIcon />
        </span>
      </Link>
    </li>
  );
});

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
  const { t } = useI18n();
  const navigate = useNavigate();
  const { settings, loaded: settingsLoaded } = useSettings();
  const {
    state: batchState,
    start: startBatchAnalysis,
    cancel: cancelBatch,
    reset: resetBatch,
  } = useBatchAnalysis();
  const profile = useLiveQuery(async () => (await getProfile()) ?? null, []);
  const [showImport, setShowImport] = useState(false);
  const [importPinned, setImportPinned] = useState(false);
  const [timeClass, setTimeClass] = useState<TimeFilter>('all');
  const [outcome, setOutcome] = useState<OutcomeFilter>('all');
  const [analysisFilter, setAnalysisFilter] = useState<AnalysisFilter>('all');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSize>(DEFAULT_PAGE_SIZE);
  const [batchMode, setBatchMode] = useState(() => batchState.status !== 'idle');
  const [batchDepth, setBatchDepth] = useState<number>(DEFAULT_ANALYSIS_DEPTH);
  const [selectedGameIds, setSelectedGameIds] = useState<Set<string>>(() => new Set());

  const allGames = useLiveQuery(async () => listLibraryGames(), []);
  const analyses = useLiveQuery(async () => listAnalyses(), []);
  const analysisByGameId = useMemo(
    () => new Map((analyses ?? []).map((analysis) => [analysis.gameId, analysis])),
    [analyses],
  );
  const activeGameIds = useMemo(
    () => new Set((batchState.progress?.active ?? []).map((item) => item.gameId)),
    [batchState.progress],
  );
  const selectedIds = useMemo(() => {
    if (!allGames) return selectedGameIds;
    const existingIds = new Set(allGames.map((game) => game.id));
    const next = new Set([...selectedGameIds].filter((id) => existingIds.has(id)));
    return next.size === selectedGameIds.size ? selectedGameIds : next;
  }, [allGames, selectedGameIds]);
  const depthChoices = useMemo<number[]>(() => {
    const values: number[] = [...ANALYSIS_DEPTH_OPTIONS];
    if (!values.includes(settings.analysisDepth)) values.push(settings.analysisDepth);
    return values;
  }, [settings.analysisDepth]);
  const handleLabel = useMemo(() => profileHandleLabel(profile ?? null), [profile]);
  const analyzeTarget = useMemo(
    () => (allGames && analyses ? pickAnalyzeTarget({ games: allGames, analyses }) : null),
    [allGames, analyses],
  );

  const games = useMemo(() => {
    if (!allGames) return undefined;
    return filterGames(
      allGames,
      { search, timeClass, outcome, analysis: analysisFilter, fromDate, toDate },
      analysisByGameId,
    );
  }, [allGames, timeClass, outcome, analysisFilter, search, fromDate, toDate, analysisByGameId]);

  const activeAdvancedFilters = [
    timeClass !== 'all',
    outcome !== 'all',
    analysisFilter !== 'all',
    fromDate !== '' || toDate !== '',
  ].filter(Boolean).length;
  const filtersActive =
    timeClass !== 'all' ||
    outcome !== 'all' ||
    analysisFilter !== 'all' ||
    search.trim() !== '' ||
    fromDate !== '' ||
    toDate !== '';
  const analyzedCount = useMemo(
    () =>
      (games ?? []).filter((game) => {
        const analysis = analysisByGameId.get(game.id);
        return (
          analysis !== undefined &&
          analysis.status === 'done' &&
          analysis.analyzedMoves >= analysis.totalMoves
        );
      }).length,
    [analysisByGameId, games],
  );
  const totalGames = games?.length ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalGames / pageSize));
  const currentPage = Math.min(page, totalPages);
  if (page !== currentPage) {
    setPage(currentPage);
  }
  const visibleGames = games
    ? games.slice((currentPage - 1) * pageSize, currentPage * pageSize)
    : [];
  const rangeStart = totalGames > 0 ? (currentPage - 1) * pageSize + 1 : 0;
  const rangeEnd = Math.min(currentPage * pageSize, totalGames);
  const summary = formatGameRange(rangeStart, rangeEnd, totalGames, t);
  const hasLibrary = (allGames?.length ?? 0) > 0;
  // The panel stays open while syncing/importing and after a completed import
  // so its banner does not collapse while the first saved games land. Users
  // collapse it explicitly with "View library" (shown for success/error/info).
  const importVisible = !hasLibrary || showImport || importPinned;

  const collapseImport = () => {
    setImportPinned(false);
    setShowImport(false);
  };

  const clearFilters = () => {
    setTimeClass('all');
    setOutcome('all');
    setAnalysisFilter('all');
    setSearch('');
    setFromDate('');
    setToDate('');
    setFiltersOpen(false);
    setPage(1);
  };

  const openBatch = () => {
    resetBatch();
    setBatchDepth(settings.analysisDepth);
    setBatchMode(true);
  };

  const closeBatch = () => {
    if (batchState.status === 'running') return;
    resetBatch();
    setSelectedGameIds(new Set());
    setBatchMode(false);
  };

  const toggleSelected = useCallback((gameId: string) => {
    setSelectedGameIds((previous) => {
      const next = new Set(previous);
      if (next.has(gameId)) next.delete(gameId);
      else next.add(gameId);
      return next;
    });
  }, []);

  const selectGames = (gameIds: readonly string[]) => {
    setSelectedGameIds((previous) => new Set([...previous, ...gameIds]));
  };

  const clearSelection = () => {
    setSelectedGameIds(new Set());
  };

  const startBatch = () => {
    if (selectedIds.size === 0) return;
    const ordered = (allGames ?? [])
      .filter((game) => selectedIds.has(game.id))
      .map((game) => game.id);
    if (ordered.length === 0) return;
    void startBatchAnalysis(ordered, batchDepth);
  };

  return (
    <div className={styles.page}>
      <PageHeader
        overline={t('games.library.overline')}
        title={t('games.library.title')}
        description={
          profile
            ? handleLabel
              ? t('games.library.description.withHandle', { handle: handleLabel })
              : t('games.library.description.noHandle')
            : t('games.library.description.noProfile')
        }
      />

      {profile === undefined ? (
        <LibrarySkeleton label={t('games.library.loadingLibrary')} />
      ) : importVisible ? (
        <ImportPanel
          profile={profile}
          analyzeGameId={analyzeTarget?.gameId ?? null}
          onOpenGame={(gameId) => navigate(analyzeLatestHref(gameId))}
          onBrowseLibrary={hasLibrary ? collapseImport : undefined}
          onImported={() => setImportPinned(true)}
          onBusyChange={(next) => {
            // Only pin on start; settling clears nothing so any result banner
            // remains visible until the user explicitly collapses the panel.
            if (next) setImportPinned(true);
          }}
        />
      ) : (
        <div className={styles.syncBar}>
          <div className={styles.syncBarCopy}>
            <span className={styles.syncBarTitle}>{t('games.library.import.title')}</span>
            <span className={styles.syncBarMeta}>
              {handleLabel
                ? t('games.library.import.metaWithHandle', { handle: handleLabel })
                : t('games.library.import.metaNoHandle')}
            </span>
          </div>
          <Button variant="secondary" size="sm" onClick={() => setShowImport(true)}>
            {t('games.library.import.button')}
          </Button>
        </div>
      )}

      <section className={styles.library} aria-label={t('games.library.sectionLabel')}>
        {games === undefined || analyses === undefined || !settingsLoaded ? (
          <LibrarySkeleton label={t('games.library.loadingGames')} />
        ) : (
          <>
            <div className={styles.libraryHead}>
              <div>
                <h2 className={styles.sectionTitle}>{t('games.library.savedGames')}</h2>
                <p className={styles.sectionSub}>
                  <span>{summary}</span>
                  {totalGames > 0 && (
                    <span> · {t('games.library.analyzedCount', { count: analyzedCount })}</span>
                  )}
                </p>
              </div>
              <div className={styles.libraryTools}>
                {games.length > 0 && (
                  <label className={styles.pageSizeField} htmlFor="games-page-size">
                    <span className={styles.pageSizeLabel}>{t('games.library.perPage')}</span>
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
                {hasLibrary && (
                  <Button
                    variant={batchMode ? 'ghost' : 'secondary'}
                    size="sm"
                    onClick={batchMode ? closeBatch : openBatch}
                    disabled={batchMode && batchState.status === 'running'}
                  >
                    {batchMode ? t('games.library.closeBatch') : t('games.library.batchAnalyze')}
                  </Button>
                )}
              </div>
            </div>

            {batchMode && (
              <BatchAnalysisPanel
                games={allGames ?? []}
                matchingGames={games}
                pageGames={visibleGames}
                analysesById={analysisByGameId}
                selectedIds={selectedIds}
                depth={batchDepth}
                depthChoices={depthChoices}
                thresholds={settings.thresholds}
                state={batchState}
                onDepthChange={setBatchDepth}
                onSelectGames={selectGames}
                onClearSelection={clearSelection}
                onStart={startBatch}
                onCancel={cancelBatch}
                onDismiss={resetBatch}
              />
            )}

            {(games.length > 0 || filtersActive) && (
              <div
                className={styles.filterBar}
                role="search"
                aria-label={t('games.library.filterBarLabel')}
              >
                <div className={styles.filterTop}>
                  <div className={cx(styles.filterGroup, styles.searchGroup)}>
                    <label htmlFor="game-search" className={styles.filterLabel}>
                      {t('games.library.search')}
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
                        placeholder={t('games.library.searchPlaceholder')}
                        autoComplete="off"
                        spellCheck={false}
                      />
                    </div>
                  </div>
                  <div className={styles.filterActions}>
                    <Button
                      variant="secondary"
                      size="sm"
                      className={styles.filtersToggle}
                      iconLeft={<FilterIcon />}
                      aria-expanded={filtersOpen}
                      aria-controls="games-advanced-filters"
                      onClick={() => setFiltersOpen((open) => !open)}
                    >
                      {t('games.library.filters')}
                      {activeAdvancedFilters > 0 ? ` · ${activeAdvancedFilters}` : ''}
                    </Button>
                    {filtersActive && games.length > 0 && (
                      <Button variant="ghost" size="sm" onClick={clearFilters}>
                        {t('games.library.clearFilters')}
                      </Button>
                    )}
                  </div>
                </div>

                <div
                  id="games-advanced-filters"
                  className={cx(styles.advancedFilters, filtersOpen && styles.advancedFiltersOpen)}
                >
                  <div
                    className={styles.filterGroup}
                    role="group"
                    aria-label={t('games.library.timeControlGroup')}
                  >
                    <span className={styles.filterLabel}>{t('games.library.timeControl')}</span>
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
                          {t(filter.labelKey)}
                        </Pill>
                      ))}
                    </div>
                  </div>
                  <div
                    className={styles.filterGroup}
                    role="group"
                    aria-label={t('games.library.resultGroup')}
                  >
                    <span className={styles.filterLabel}>{t('games.library.result')}</span>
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
                          {t(filter.labelKey)}
                        </Pill>
                      ))}
                    </div>
                  </div>
                  <div
                    className={styles.filterGroup}
                    role="group"
                    aria-label={t('games.library.analysisGroup')}
                  >
                    <span className={styles.filterLabel}>{t('games.library.analysis')}</span>
                    <div className={styles.pillRow}>
                      {ANALYSIS_FILTERS.map((filter) => (
                        <Pill
                          key={filter.value}
                          active={analysisFilter === filter.value}
                          onClick={() => {
                            setAnalysisFilter(filter.value);
                            setPage(1);
                          }}
                        >
                          {t(filter.labelKey)}
                        </Pill>
                      ))}
                    </div>
                  </div>
                  <div className={styles.filterGroup}>
                    <span id="date-range-label" className={styles.filterLabel}>
                      {t('games.library.dateRange')}
                    </span>
                    <div className={styles.dateRow} role="group" aria-labelledby="date-range-label">
                      <label className={styles.dateField}>
                        <span className={styles.dateLabel}>{t('games.library.from')}</span>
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
                        <span className={styles.dateLabel}>{t('games.library.to')}</span>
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
                </div>
              </div>
            )}

            {games.length === 0 ? (
              filtersActive ? (
                <EmptyState
                  icon={<BoardIcon />}
                  title={t('games.library.empty.noMatchTitle')}
                  description={t('games.library.empty.noMatchDescription')}
                  action={
                    <Button variant="secondary" size="sm" onClick={clearFilters}>
                      {t('games.library.clearFilters')}
                    </Button>
                  }
                />
              ) : (
                <EmptyState
                  icon={<BoardIcon />}
                  title={t('games.library.empty.noGamesTitle')}
                  description={t('games.library.empty.noGamesDescription')}
                />
              )
            ) : (
              <>
                <ul className={styles.gameList} aria-label={t('games.library.savedGames')}>
                  {visibleGames.map((game) => (
                    <GameRow
                      key={game.id}
                      game={game}
                      analysis={analysisByGameId.get(game.id)}
                      activelyAnalyzing={
                        batchState.status === 'running' && activeGameIds.has(game.id)
                      }
                      selectionMode={batchMode}
                      selected={selectedIds.has(game.id)}
                      selectionDisabled={batchState.status !== 'idle'}
                      onToggleSelected={toggleSelected}
                    />
                  ))}
                </ul>
                <Pagination
                  page={currentPage}
                  totalPages={totalPages}
                  onPageChange={setPage}
                  label={t('games.library.savedGamesPages')}
                />
              </>
            )}
          </>
        )}
      </section>
    </div>
  );
}
