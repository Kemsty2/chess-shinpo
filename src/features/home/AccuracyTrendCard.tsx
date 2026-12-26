import { Card } from '../../components/ui/Card';
import type { AccuracyTrendPoint } from '../progress/stats';
import { TrendChart } from '../progress/TrendChart';
import styles from './HomeWidgets.module.css';

export function AccuracyTrendCard({ points }: { points: AccuracyTrendPoint[] }) {
  return (
    <Card className={styles.trendCard}>
      <TrendChart points={points} />
    </Card>
  );
}
