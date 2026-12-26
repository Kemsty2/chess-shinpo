import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Button } from '../../components/ui/Button';
import { EmptyState, Skeleton } from '../../components/ui/Feedback';
import { PageHeader } from '../../components/ui/PageHeader';
import { getAnalysis, getMoveEvals } from '../../db/analysisRepositories';
import { getAdjacentGames, getGame, type AdjacentGames } from '../../db/repositories';
import { getSettings } from '../../db/settingsRepositories';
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

export function GameDetailPage() {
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
    return (
      <div className={styles.loadingBlock} role="status">
        <span className="sr-only">Loading game…</span>
        <Skeleton width="48%" height={24} />
        <Skeleton width="100%" height={420} />
      </div>
    );
  }

  if (record.game === null) {
    return (
      <div className={styles.page}>
        <PageHeader
          overline="Library"
          title="Game not found"
          description="This game is not in your local library."
        />
        <EmptyState
          title="Nothing here"
          description="Go back to games to pick another one."
          action={
            <Button variant="secondary" size="sm" onClick={() => navigate('/games')}>
              Back to games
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
