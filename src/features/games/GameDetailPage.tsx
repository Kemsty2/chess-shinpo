import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Button } from '../../components/ui/Button';
import { EmptyState, Skeleton } from '../../components/ui/Feedback';
import { PageHeader } from '../../components/ui/PageHeader';
import { getAnalysis, getMoveEvals } from '../../db/analysisRepositories';
import { getAdjacentGames, getGame, type AdjacentGames } from '../../db/repositories';
import { getSettings } from '../../db/settingsRepositories';
import { useI18n } from '../../i18n';
import { ANALYSIS_DEPTH_QUICK } from '../analysis/types';
import { DEFAULT_SETTINGS, type AppSettings } from '../settings/model';
import { GameViewer } from './GameViewer';
import styles from './GamesPage.module.css';

interface DetailRecord {
  game: Awaited<ReturnType<typeof getGame>>;
  analysis: Awaited<ReturnType<typeof getAnalysis>>;
  moves: Awaited<ReturnType<typeof getMoveEvals>>;
  settings: AppSettings;
  neighbors: AdjacentGames | null;
}

const EMPTY_RECORD: DetailRecord = {
  game: null,
  analysis: null,
  moves: [],
  settings: DEFAULT_SETTINGS,
  neighbors: null,
};

function ViewerSkeleton() {
  const { t } = useI18n();
  return (
    <div className={styles.viewerSkeleton} role="status" aria-busy="true">
      <span className="sr-only">{t('games.detail.loading')}</span>
      <div className={styles.skeletonTopBar} aria-hidden="true">
        <Skeleton width={44} height={44} className={styles.skeletonCircle} />
        <div className={styles.skeletonTitle}>
          <Skeleton width="22%" height={12} />
          <Skeleton width="58%" height={30} className={styles.skeletonTitleBar} />
          <Skeleton width="74%" height={12} />
        </div>
        <div className={styles.skeletonChips}>
          <Skeleton width={118} height={26} />
          <Skeleton width={50} height={26} />
        </div>
      </div>
      <div className={styles.skeletonGrid} aria-hidden="true">
        <div className={styles.skeletonBoardColumn}>
          <Skeleton width="34%" height={22} />
          <Skeleton width="100%" height={420} className={styles.skeletonBoard} />
          <Skeleton width="34%" height={22} />
          <div className={styles.skeletonControls}>
            {Array.from({ length: 5 }, (_, index) => (
              <Skeleton key={index} width={44} height={44} className={styles.skeletonCircle} />
            ))}
            <Skeleton width={104} height={14} />
          </div>
        </div>
        <div className={styles.skeletonPanel}>
          <div className={styles.skeletonTabs}>
            <Skeleton width={78} height={44} />
            <Skeleton width={70} height={44} />
            <Skeleton width={92} height={44} />
          </div>
          <div className={styles.skeletonStats}>
            {Array.from({ length: 3 }, (_, index) => (
              <Skeleton key={index} width="100%" height={68} className={styles.skeletonTile} />
            ))}
          </div>
          <Skeleton width="100%" height={148} className={styles.skeletonTile} />
          <Skeleton width="100%" height={172} className={styles.skeletonTile} />
        </div>
      </div>
    </div>
  );
}

export function GameDetailPage() {
  const { t } = useI18n();
  const { gameId = '' } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const autoAnalyzeDepth =
    searchParams.get('analyze') === 'quick' ? ANALYSIS_DEPTH_QUICK : undefined;
  const record = useLiveQuery<DetailRecord>(async () => {
    if (!gameId) return EMPTY_RECORD;
    const game = await getGame(gameId);
    if (!game) return EMPTY_RECORD;
    const [analysis, moves, settings, neighbors] = await Promise.all([
      getAnalysis(gameId),
      getMoveEvals(gameId),
      getSettings(),
      getAdjacentGames(gameId),
    ]);
    return { game, analysis, moves, settings, neighbors };
  }, [gameId]);

  if (record === undefined) {
    return <ViewerSkeleton />;
  }

  if (record.game === null) {
    return (
      <div className={styles.page}>
        <PageHeader
          overline={t('games.library.overline')}
          title={t('games.detail.notFoundTitle')}
          description={t('games.detail.notFoundDescription')}
        />
        <EmptyState
          title={t('games.detail.emptyTitle')}
          description={t('games.detail.emptyDescription')}
          action={
            <Button variant="secondary" size="sm" onClick={() => navigate('/games')}>
              {t('games.common.backToGames')}
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <GameViewer
      key={record.game.id}
      game={record.game}
      analysis={record.analysis}
      moveEvals={record.moves}
      settings={record.settings}
      autoAnalyzeDepth={autoAnalyzeDepth}
      neighbors={record.neighbors}
    />
  );
}
