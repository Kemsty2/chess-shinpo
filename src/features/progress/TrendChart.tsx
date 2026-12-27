import { useI18n } from '../../i18n';
import type { AccuracyTrendPoint } from './stats';
import styles from './ProgressPage.module.css';

export interface TrendChartProps {
  points: AccuracyTrendPoint[];
}

const WIDTH = 340;
const HEIGHT = 132;
const PAD_X = 14;
const PAD_Y = 14;

function xFor(index: number, count: number): number {
  if (count <= 1) return WIDTH / 2;
  return PAD_X + (index / (count - 1)) * (WIDTH - PAD_X * 2);
}

function yFor(accuracy: number): number {
  const clamped = Math.min(100, Math.max(0, accuracy));
  return PAD_Y + (1 - clamped / 100) * (HEIGHT - PAD_Y * 2);
}

function formatAccuracy(accuracy: number): string {
  return `${accuracy.toFixed(1)}%`;
}

export function TrendChart({ points }: TrendChartProps) {
  const { t, locale } = useI18n();
  const coordinates = points.map((point, index) => ({
    point,
    x: xFor(index, points.length),
    y: yFor(point.accuracy),
  }));
  const line = coordinates.map(({ x, y }) => `${x},${y}`).join(' ');
  const area = coordinates.length
    ? `${PAD_X},${HEIGHT - PAD_Y} ${line} ${WIDTH - PAD_X},${HEIGHT - PAD_Y}`
    : '';
  const latest = points[points.length - 1];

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
        <line className={styles.chartGuide} x1={PAD_X} y1={PAD_Y} x2={WIDTH - PAD_X} y2={PAD_Y} />
        <line
          className={styles.chartGuide}
          x1={PAD_X}
          y1={HEIGHT / 2}
          x2={WIDTH - PAD_X}
          y2={HEIGHT / 2}
        />
        <line
          className={styles.chartGuide}
          x1={PAD_X}
          y1={HEIGHT - PAD_Y}
          x2={WIDTH - PAD_X}
          y2={HEIGHT - PAD_Y}
        />
        {coordinates.length > 1 && <polygon className={styles.chartArea} points={area} />}
        {coordinates.length > 1 && (
          <polyline className={styles.chartLine} points={line} fill="none" />
        )}
        {coordinates.map(({ point, x, y }) => (
          <circle key={point.gameId} className={styles.chartPoint} cx={x} cy={y} r={3.5} />
        ))}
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
