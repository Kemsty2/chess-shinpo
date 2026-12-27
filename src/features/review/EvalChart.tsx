import { useMemo, type KeyboardEvent } from 'react';
import { cx } from '../../components/ui/cx';
import type { MoveEvalEntity } from '../../db/database';
import { useI18n } from '../../i18n';
import { MOVE_CLASSIFICATION_LABELS } from '../analysis/classification';
import type { SevereClassification } from '../analysis/types';
import { buildEvalSeries, isSevereClassification, type SideToMove } from './review';
import styles from './Review.module.css';

export interface EvalChartProps {
  moves: MoveEvalEntity[];
  totalMoves: number;
  currentPly: number;
  /** When set, mistake markers are shown only for this side's moves. */
  userColor?: SideToMove;
  onSelectPly: (ply: number) => void;
}

const WIDTH = 320;
const HEIGHT = 112;
const PADDING_X = 10;
const PADDING_Y = 12;

const DOT_CLASS: Record<SevereClassification, string | undefined> = {
  inaccuracy: styles.dotInaccuracy,
  mistake: styles.dotMistake,
  miss: styles.dotMiss,
  blunder: styles.dotBlunder,
};

function xForPly(ply: number, maxPly: number): number {
  return PADDING_X + (Math.min(maxPly, Math.max(0, ply)) / maxPly) * (WIDTH - PADDING_X * 2);
}

function yForPercent(percent: number): number {
  return PADDING_Y + (1 - Math.min(100, Math.max(0, percent)) / 100) * (HEIGHT - PADDING_Y * 2);
}

export function EvalChart({
  moves,
  totalMoves,
  currentPly,
  userColor,
  onSelectPly,
}: EvalChartProps) {
  const { t } = useI18n();
  const points = useMemo(() => buildEvalSeries(moves), [moves]);
  const userPlies = useMemo(
    () =>
      userColor === undefined
        ? null
        : new Set(moves.filter((move) => move.color === userColor).map((move) => move.ply)),
    [moves, userColor],
  );
  const maxPly = Math.max(1, totalMoves);

  const coordinates = points.map((point) => ({
    point,
    x: xForPly(point.ply, maxPly),
    y: yForPercent(point.whiteWinPercent),
  }));
  const linePath = coordinates
    .map(({ x, y }, index) => `${index === 0 ? 'M' : 'L'}${x.toFixed(2)} ${y.toFixed(2)}`)
    .join(' ');
  const first = coordinates[0];
  const last = coordinates[coordinates.length - 1];
  const areaPath =
    first && last
      ? `${linePath} L ${last.x.toFixed(2)} ${HEIGHT - PADDING_Y} L ${first.x.toFixed(2)} ${HEIGHT - PADDING_Y} Z`
      : '';
  const currentX = xForPly(currentPly, maxPly);
  const mistakes = coordinates.filter(
    (entry) =>
      entry.point.classification !== null &&
      isSevereClassification(entry.point.classification) &&
      (userPlies === null || userPlies.has(entry.point.ply)),
  );

  const selectOnKey = (event: KeyboardEvent<SVGGElement>, ply: number) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    onSelectPly(ply);
  };

  return (
    <figure className={styles.chart}>
      <figcaption className={styles.chartCaption}>
        <span className={styles.chartTitle}>{t('review.chart.title')}</span>
        <span className={styles.chartLegend}>{t('review.chart.legend')}</span>
      </figcaption>
      <div className={styles.chartCanvas}>
        <svg
          className={styles.chartSvg}
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          role="img"
          aria-label={t('review.chart.ariaLabel', { count: totalMoves })}
        >
          <line
            className={styles.chartMidline}
            x1={PADDING_X}
            x2={WIDTH - PADDING_X}
            y1={yForPercent(50)}
            y2={yForPercent(50)}
          />
          {coordinates.length > 1 && (
            <>
              <path className={styles.chartArea} d={areaPath} />
              <path className={styles.chartLine} d={linePath} />
            </>
          )}
          {mistakes.map(({ point, x, y }) => {
            const classification = point.classification;
            if (!classification || !isSevereClassification(classification)) return null;
            return (
              <g
                key={`mistake-${point.ply}`}
                data-mistake-ply={point.ply}
                className={cx(styles.chartDotGroup, DOT_CLASS[classification])}
                role="button"
                tabIndex={0}
                aria-label={t('review.chart.jumpTo', {
                  classification: MOVE_CLASSIFICATION_LABELS[classification].toLowerCase(),
                  ply: point.ply,
                })}
                onClick={() => onSelectPly(point.ply)}
                onKeyDown={(event) => selectOnKey(event, point.ply)}
              >
                <circle className={styles.chartDotHalo} cx={x} cy={y} r={6} />
                <circle className={styles.chartDot} cx={x} cy={y} r={3} />
              </g>
            );
          })}
          <line
            className={styles.chartMarker}
            x1={currentX}
            x2={currentX}
            y1={PADDING_Y}
            y2={HEIGHT - PADDING_Y}
          />
        </svg>
        <input
          type="range"
          className={styles.chartScrubber}
          min={0}
          max={Math.max(0, totalMoves)}
          step={1}
          value={Math.min(currentPly, Math.max(0, totalMoves))}
          aria-label={t('review.chart.scrubberLabel')}
          onChange={(event) => onSelectPly(Number(event.target.value))}
        />
      </div>
      <table className="sr-only">
        <caption>{t('review.chart.tableCaption')}</caption>
        <thead>
          <tr>
            <th scope="col">{t('review.chart.colPly')}</th>
            <th scope="col">{t('review.chart.colWhiteWin')}</th>
            <th scope="col">{t('review.chart.colClassification')}</th>
          </tr>
        </thead>
        <tbody>
          {points.map((point) => (
            <tr key={point.ply}>
              <td>{point.ply}</td>
              <td>{Math.round(point.whiteWinPercent)}%</td>
              <td>
                {point.classification
                  ? MOVE_CLASSIFICATION_LABELS[point.classification].toLowerCase()
                  : t('review.chart.start')}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
