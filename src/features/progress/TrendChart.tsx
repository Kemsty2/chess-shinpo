import { useI18n } from '../../i18n';
import type { AccuracyTrendPoint } from './stats';
import styles from './ProgressPage.module.css';

export interface TrendChartProps {
  points: AccuracyTrendPoint[];
}

const WIDTH = 360;
const HEIGHT = 170;
const PAD_LEFT = 38;
const PAD_RIGHT = 16;
const PAD_TOP = 24;
const PAD_BOTTOM = 26;
const PLOT_WIDTH = WIDTH - PAD_LEFT - PAD_RIGHT;
const PLOT_HEIGHT = HEIGHT - PAD_TOP - PAD_BOTTOM;
const Y_TICKS = [100, 50, 0];

function xFor(index: number, count: number): number {
  if (count <= 1) return PAD_LEFT + PLOT_WIDTH / 2;
  return PAD_LEFT + (index / (count - 1)) * PLOT_WIDTH;
}

function yFor(accuracy: number): number {
  const clamped = Math.min(100, Math.max(0, accuracy));
  return PAD_TOP + (1 - clamped / 100) * PLOT_HEIGHT;
}

function formatAccuracy(accuracy: number): string {
  return `${accuracy.toFixed(1)}%`;
}

function formatShortDate(timestamp: number, locale: string): string {
  return new Intl.DateTimeFormat(locale === 'fr' ? 'fr-FR' : 'en', {
    day: 'numeric',
    month: 'short',
  }).format(new Date(timestamp));
}

function formatFullDate(timestamp: number, locale: string): string {
  return new Intl.DateTimeFormat(locale === 'fr' ? 'fr-FR' : 'en', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(timestamp));
}

function xTickIndices(count: number): number[] {
  if (count <= 1) return count === 1 ? [0] : [];
  if (count === 2) return [0, 1];
  return [...new Set([0, Math.floor((count - 1) / 2), count - 1])];
}

export function TrendChart({ points }: TrendChartProps) {
  const { t, locale } = useI18n();
  const coordinates = points.map((point, index) => ({
    point,
    x: xFor(index, points.length),
    y: yFor(point.accuracy),
  }));
  const line = coordinates.map(({ x, y }) => `${x},${y}`).join(' ');
  const baseline = HEIGHT - PAD_BOTTOM;
  const area = coordinates.length
    ? `${PAD_LEFT},${baseline} ${line} ${WIDTH - PAD_RIGHT},${baseline}`
    : '';
  const latest = points[points.length - 1];
  const latestCoordinate = coordinates[coordinates.length - 1];
  const latestAnchor =
    latestCoordinate && latestCoordinate.x > WIDTH - PAD_RIGHT - 24 ? 'end' : 'middle';

  return (
    <figure className={styles.chartFigure}>
      <figcaption className={styles.sectionHead}>
        <h2 className={styles.sectionTitle}>{t('progress.trend.title')}</h2>
        {latest && (
          <span className={styles.chartMeta}>
            {t('progress.trend.latest', { accuracy: formatAccuracy(latest.accuracy) })}
          </span>
        )}
      </figcaption>
      <svg
        className={styles.chartSvg}
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label={t('progress.trend.chartLabel', { count: points.length })}
      >
        {Y_TICKS.map((tick) => {
          const y = yFor(tick);
          return (
            <g key={tick}>
              <line
                className={styles.chartGuide}
                x1={PAD_LEFT}
                y1={y}
                x2={WIDTH - PAD_RIGHT}
                y2={y}
              />
              <text
                className={styles.chartAxisLabel}
                x={PAD_LEFT - 8}
                y={y}
                textAnchor="end"
                dominantBaseline="middle"
              >
                {tick}%
              </text>
            </g>
          );
        })}
        {xTickIndices(points.length).map((index) => {
          const coordinate = coordinates[index];
          if (!coordinate) return null;
          const anchor =
            points.length === 1
              ? 'middle'
              : index === 0
                ? 'start'
                : index === points.length - 1
                  ? 'end'
                  : 'middle';
          return (
            <text
              key={`${coordinate.point.gameId}-x`}
              className={styles.chartAxisLabel}
              x={coordinate.x}
              y={HEIGHT - 7}
              textAnchor={anchor}
            >
              {formatShortDate(coordinate.point.completedAt, locale)}
            </text>
          );
        })}
        {coordinates.length > 1 && <polygon className={styles.chartArea} points={area} />}
        {coordinates.length > 1 && (
          <polyline className={styles.chartLine} points={line} fill="none" />
        )}
        {coordinates.map(({ point, x, y }) => (
          <circle key={point.gameId} className={styles.chartPoint} cx={x} cy={y} r={3.5}>
            <title>
              {t('progress.trend.pointTooltip', {
                date: formatFullDate(point.completedAt, locale),
                accuracy: formatAccuracy(point.accuracy),
              })}
            </title>
          </circle>
        ))}
        {latest && latestCoordinate && (
          <text
            className={styles.chartCurrentLabel}
            x={latestAnchor === 'end' ? latestCoordinate.x - 2 : latestCoordinate.x}
            y={Math.max(PAD_TOP + 10, latestCoordinate.y - 10)}
            textAnchor={latestAnchor}
          >
            {formatAccuracy(latest.accuracy)}
          </text>
        )}
      </svg>
      <table className="sr-only" aria-label={t('progress.trend.tableLabel')}>
        <thead>
          <tr>
            <th scope="col">{t('progress.trend.columns.game')}</th>
            <th scope="col">{t('progress.trend.columns.opponent')}</th>
            <th scope="col">{t('progress.trend.columns.accuracy')}</th>
          </tr>
        </thead>
        <tbody>
          {points.map((point) => (
            <tr key={point.gameId}>
              <td>
                {new Date(point.completedAt).toLocaleDateString(
                  locale === 'fr' ? 'fr-FR' : undefined,
                )}
              </td>
              <td>{point.opponent ?? t('progress.trend.unknownOpponent')}</td>
              <td>{formatAccuracy(point.accuracy)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
