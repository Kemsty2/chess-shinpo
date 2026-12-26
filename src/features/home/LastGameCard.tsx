import { useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { cx } from '../../components/ui/cx';
import { ArrowRightIcon } from '../../components/ui/icons';
import type { GameOutcome } from '../../db/database';
import {
  formatGameDate,
  formatOutcomeLabel,
  formatTimeClass,
  formatTimeControl,
} from '../games/format';
import type { AccuracyTrendPoint } from '../progress/stats';
import { analyzeLatestHref } from '../games/nextStep';
import { formatAccuracy, formatAccuracyDelta, type LastGameInsight } from './homeData';
import styles from './Home.module.css';

const OUTCOME_CLASS: Record<GameOutcome, string | undefined> = {
  win: styles.resultWin,
  loss: styles.resultLoss,
  draw: styles.resultDraw,
};

const SPARK_WIDTH = 132;
const SPARK_HEIGHT = 38;
const SPARK_PAD = 5;

function AccuracySparkline({ points }: { points: AccuracyTrendPoint[] }) {
  if (points.length < 2) return null;

  const xFor = (index: number) =>
    SPARK_PAD + (index / (points.length - 1)) * (SPARK_WIDTH - SPARK_PAD * 2);
  const yFor = (accuracy: number) =>
    SPARK_PAD + (1 - Math.min(100, Math.max(0, accuracy)) / 100) * (SPARK_HEIGHT - SPARK_PAD * 2);
  const coordinates = points.map((point, index) => ({
    x: xFor(index),
    y: yFor(point.accuracy),
  }));
  const line = coordinates.map(({ x, y }) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');

  return (
    <svg
      className={styles.sparkline}
      viewBox={`0 0 ${SPARK_WIDTH} ${SPARK_HEIGHT}`}
      role="img"
      aria-label={`Accuracy trend across last ${points.length} analyzed games`}
    >
      <polyline className={styles.sparklineLine} points={line} fill="none" />
      {coordinates.map(({ x, y }, index) => (
        <circle
          key={points[index]?.gameId ?? index}
          className={styles.sparklineDot}
          cx={x}
          cy={y}
          r={2.6}
        />
      ))}
    </svg>
  );
}

export function LastGameCard({ insight }: { insight: LastGameInsight }) {
  const navigate = useNavigate();
  const { game, analysis, accuracy, accuracyDelta, sparkline, mistakeSummary } = insight;
  const opponent = game.userColor === 'white' ? game.black : game.white;
  const analyzed = analysis !== null;
  const meta = [
    game.opening ?? 'Opening unknown',
    formatTimeClass(game.timeClass),
    formatTimeControl(game.timeControl),
    formatGameDate(game.endTime),
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <Card variant="ink" className={styles.lastGameCard} role="region" aria-label="Last game">
      <div className={styles.lastGameHead}>
        <span className={styles.overlineOnInk}>Last game</span>
        <span className={cx(styles.resultPill, OUTCOME_CLASS[game.userOutcome])}>
          {formatOutcomeLabel(game.userOutcome)}
        </span>
      </div>

      <div className={styles.lastGameBody}>
        <div className={styles.lastGameInfo}>
          <h2 className={styles.lastGameTitle}>vs. {opponent.username}</h2>
          <p className={styles.lastGameMeta}>{meta}</p>
          <p className={styles.lastGameSummary}>
            {analyzed
              ? mistakeSummary
              : 'Not analyzed yet. Run Stockfish locally to find the moments that decided this game.'}
          </p>
          {analysis && <p className={styles.lastGameDepth}>Analyzed at depth {analysis.depth}</p>}
        </div>

        <div className={styles.lastGameScore}>
          {accuracy !== null ? (
            <>
              <span className={styles.accuracyValue}>{formatAccuracy(accuracy)}</span>
              <span className={styles.accuracyLabel}>Accuracy</span>
              {accuracyDelta !== null && (
                <span
                  className={styles.accuracyDelta}
                  data-trend={accuracyDelta > 0 ? 'up' : accuracyDelta < 0 ? 'down' : 'flat'}
                >
                  {formatAccuracyDelta(accuracyDelta)}
                </span>
              )}
            </>
          ) : (
            <>
              <span className={styles.accuracyValueMuted}>—</span>
              <span className={styles.accuracyLabel}>{analyzed ? 'Analyzed' : 'Not analyzed'}</span>
            </>
          )}
          <AccuracySparkline points={sparkline} />
        </div>
      </div>

      <div className={styles.lastGameActions}>
        <Button
          variant="accent"
          onClick={() =>
            navigate(
              analyzed ? `/games/${encodeURIComponent(game.id)}` : analyzeLatestHref(game.id),
            )
          }
          iconRight={<ArrowRightIcon />}
        >
          {analyzed ? 'Review last game' : 'Analyze last game'}
        </Button>
      </div>
    </Card>
  );
}
