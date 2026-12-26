import { Button } from '../../components/ui/Button';
import { cx } from '../../components/ui/cx';
import { ChevronLeftIcon, ChevronRightIcon } from '../../components/ui/icons';
import type { GameEntity } from '../../db/database';
import type { AdjacentGames } from '../../db/repositories';
import { formatGameDate } from './format';
import styles from './GameNav.module.css';

function opponentLabel(game: GameEntity): string {
  const opponent = game.userColor === 'white' ? game.black.username : game.white.username;
  return `vs. ${opponent}, ${formatGameDate(game.endTime)}`;
}

export interface GameNavProps {
  neighbors: AdjacentGames;
  onNavigate: (gameId: string) => void;
}

export function GameNav({ neighbors, onNavigate }: GameNavProps) {
  if (neighbors.total < 2) return null;
  const { index, total, newer, older } = neighbors;

  return (
    <nav className={styles.nav} aria-label="Game navigation">
      <Button
        variant="secondary"
        size="sm"
        className={cx(styles.navButton, styles.navButtonNewer)}
        iconLeft={<ChevronLeftIcon />}
        disabled={newer === null}
        onClick={() => newer && onNavigate(newer.id)}
        aria-label={newer ? `Newer game: ${opponentLabel(newer)}` : 'Newer game'}
      >
        <span className={styles.navButtonCopy}>
          <span className={styles.navButtonTitle}>Newer</span>
          {newer && <span className={styles.navButtonHint}>{opponentLabel(newer)}</span>}
        </span>
      </Button>
      <span className={styles.position} aria-live="polite">
        Game {index + 1} of {total}
      </span>
      <Button
        variant="secondary"
        size="sm"
        className={cx(styles.navButton, styles.navButtonOlder)}
        iconRight={<ChevronRightIcon />}
        disabled={older === null}
        onClick={() => older && onNavigate(older.id)}
        aria-label={older ? `Older game: ${opponentLabel(older)}` : 'Older game'}
      >
        <span className={styles.navButtonCopy}>
          <span className={styles.navButtonTitle}>Older</span>
          {older && <span className={styles.navButtonHint}>{opponentLabel(older)}</span>}
        </span>
      </Button>
    </nav>
  );
}
