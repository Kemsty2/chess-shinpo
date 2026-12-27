import { Button } from '../../components/ui/Button';
import { cx } from '../../components/ui/cx';
import { ChevronLeftIcon, ChevronRightIcon } from '../../components/ui/icons';
import type { GameEntity } from '../../db/database';
import type { AdjacentGames } from '../../db/repositories';
import { useI18n } from '../../i18n';
import { formatGameDate } from './format';
import styles from './GameNav.module.css';

export interface GameNavProps {
  neighbors: AdjacentGames;
  onNavigate: (gameId: string) => void;
}

export function GameNav({ neighbors, onNavigate }: GameNavProps) {
  const { t } = useI18n();
  const opponentLabel = (game: GameEntity) => {
    const opponent = game.userColor === 'white' ? game.black.username : game.white.username;
    return t('games.nav.opponentLabel', {
      opponent,
      date: formatGameDate(game.endTime),
    });
  };

  if (neighbors.total < 2) return null;
  const { index, total, newer, older } = neighbors;

  return (
    <nav className={styles.nav} aria-label={t('games.nav.label')}>
      <Button
        variant="secondary"
        size="sm"
        className={cx(styles.navButton, styles.navButtonNewer)}
        iconLeft={<ChevronLeftIcon />}
        disabled={newer === null}
        onClick={() => newer && onNavigate(newer.id)}
        aria-label={
          newer
            ? t('games.nav.newerGameWithLabel', { label: opponentLabel(newer) })
            : t('games.nav.newerGame')
        }
      >
        <span className={styles.navButtonCopy}>
          <span className={styles.navButtonTitle}>{t('games.nav.newer')}</span>
          {newer && <span className={styles.navButtonHint}>{opponentLabel(newer)}</span>}
        </span>
      </Button>
      <span className={styles.position} aria-live="polite">
        {t('games.nav.position', { current: index + 1, total })}
      </span>
      <Button
        variant="secondary"
        size="sm"
        className={cx(styles.navButton, styles.navButtonOlder)}
        iconRight={<ChevronRightIcon />}
        disabled={older === null}
        onClick={() => older && onNavigate(older.id)}
        aria-label={
          older
            ? t('games.nav.olderGameWithLabel', { label: opponentLabel(older) })
            : t('games.nav.olderGame')
        }
      >
        <span className={styles.navButtonCopy}>
          <span className={styles.navButtonTitle}>{t('games.nav.older')}</span>
          {older && <span className={styles.navButtonHint}>{opponentLabel(older)}</span>}
        </span>
      </Button>
    </nav>
  );
}
