import { useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Button } from '../../components/ui/Button';
import { EmptyState, Skeleton } from '../../components/ui/Feedback';
import { PageHeader } from '../../components/ui/PageHeader';
import { getGame } from '../../db/repositories';
import { GameViewer } from './GameViewer';
import styles from './GamesPage.module.css';

export function GameDetailPage() {
  const { gameId = '' } = useParams();
  const navigate = useNavigate();
  const game = useLiveQuery(async () => (gameId ? getGame(gameId) : null), [gameId]);

  if (game === undefined) {
    return (
      <div className={styles.loadingBlock} role="status">
        <span className="sr-only">Loading game…</span>
        <Skeleton width="48%" height={24} />
        <Skeleton width="100%" height={420} />
      </div>
    );
  }

  if (game === null) {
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

  return <GameViewer game={game} />;
}
