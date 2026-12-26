import { useNavigate } from 'react-router-dom';
import { Board } from '../../components/chess/Board';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Chip } from '../../components/ui/Chip';
import { ArrowRightIcon } from '../../components/ui/icons';
import { formatDateTime } from '../games/format';
import { THEME_LABELS } from '../puzzles/types';
import type { DailyPuzzle } from './homeData';
import styles from './HomeWidgets.module.css';

export function DailyPuzzleCard({ daily }: { daily: DailyPuzzle }) {
  const navigate = useNavigate();
  const { puzzle, due } = daily;
  const side = puzzle.sideToMove === 'w' ? 'White' : 'Black';

  return (
    <Card className={styles.puzzleCard} role="region" aria-label="Daily puzzle">
      <div className={styles.widgetHead}>
        <span className={styles.kicker}>{due ? 'Puzzle of the day' : 'Puzzle preview'}</span>
        <Chip tone={due ? 'coral' : 'neutral'}>{due ? 'Due now' : 'Up next'}</Chip>
      </div>

      <div className={styles.puzzleBoardWrap}>
        <Board
          fen={puzzle.fen}
          orientation={puzzle.sideToMove === 'b' ? 'black' : 'white'}
          ariaLabel={`Puzzle position, ${side} to move`}
          className={styles.puzzleBoard}
        />
      </div>

      <div>
        <h2 className={styles.puzzleTitle}>{side} to move</h2>
        <p className={styles.puzzleMeta}>
          {THEME_LABELS[puzzle.theme]} · from move {puzzle.moveNumber}
        </p>
        {!due && <p className={styles.puzzleMeta}>Next review {formatDateTime(puzzle.dueAt)}</p>}
      </div>

      <div className={styles.widgetActions}>
        <Button
          variant={due ? 'accent' : 'secondary'}
          onClick={() => navigate('/puzzles')}
          iconRight={<ArrowRightIcon />}
        >
          {due ? 'Solve puzzle' : 'Open puzzles'}
        </Button>
      </div>
    </Card>
  );
}
