import { useNavigate } from 'react-router-dom';
import { Board } from '../../components/chess/Board';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Chip } from '../../components/ui/Chip';
import { ArrowRightIcon } from '../../components/ui/icons';
import { useI18n } from '../../i18n';
import { formatDateTime } from '../games/format';
import { THEME_LABELS } from '../puzzles/types';
import type { DailyPuzzle } from './homeData';
import styles from './HomeWidgets.module.css';

export function DailyPuzzleCard({ daily }: { daily: DailyPuzzle }) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { puzzle, due } = daily;
  const side = puzzle.sideToMove === 'w' ? t('common.colors.white') : t('common.colors.black');

  return (
    <Card className={styles.puzzleCard} role="region" aria-label={t('home.daily.region')}>
      <div className={styles.widgetHead}>
        <span className={styles.kicker}>
          {due ? t('home.daily.kicker.due') : t('home.daily.kicker.preview')}
        </span>
        <Chip tone={due ? 'coral' : 'neutral'}>
          {due ? t('home.daily.chip.due') : t('home.daily.chip.next')}
        </Chip>
      </div>

      <div className={styles.puzzleBoardWrap}>
        <Board
          fen={puzzle.fen}
          orientation={puzzle.sideToMove === 'b' ? 'black' : 'white'}
          ariaLabel={t('home.daily.boardAria', { side })}
          className={styles.puzzleBoard}
        />
      </div>

      <div>
        <h2 className={styles.puzzleTitle}>{t('home.daily.toMove', { side })}</h2>
        <p className={styles.puzzleMeta}>
          {t('home.daily.meta', {
            theme: THEME_LABELS[puzzle.theme],
            move: puzzle.moveNumber,
          })}
        </p>
        {!due && (
          <p className={styles.puzzleMeta}>
            {t('home.daily.nextReview', { date: formatDateTime(puzzle.dueAt) })}
          </p>
        )}
      </div>

      <div className={styles.widgetActions}>
        <Button
          variant={due ? 'accent' : 'secondary'}
          onClick={() => navigate('/puzzles')}
          iconRight={<ArrowRightIcon />}
        >
          {due ? t('home.daily.solve') : t('home.daily.open')}
        </Button>
      </div>
    </Card>
  );
}
