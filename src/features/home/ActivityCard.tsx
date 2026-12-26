import { Link, useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ArrowRightIcon } from '../../components/ui/icons';
import { formatDateTime } from '../games/format';
import type { ActivityItem } from '../progress/stats';
import styles from './HomeWidgets.module.css';

export function ActivityCard({ items }: { items: ActivityItem[] }) {
  const navigate = useNavigate();

  return (
    <Card className={styles.activityCard} aria-labelledby="home-activity-heading">
      <div className={styles.widgetHead}>
        <h2 id="home-activity-heading" className={styles.sectionTitle}>
          Latest activity
        </h2>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => navigate('/progress')}
          iconRight={<ArrowRightIcon />}
        >
          Progress
        </Button>
      </div>

      {items.length === 0 ? (
        <p className={styles.activityEmpty}>
          Analyze a game or solve a puzzle to start your activity feed.
        </p>
      ) : (
        <ul className={styles.activityList} aria-label="Latest activity">
          {items.map((item) => (
            <li key={item.id} className={styles.activityItem}>
              <span className={styles.activityKind} data-kind={item.kind}>
                {item.kind === 'analysis' ? 'Analysis' : 'Puzzle'}
              </span>
              <div className={styles.activityBody}>
                <Link to={item.href} className={styles.activityLink}>
                  {item.title}
                </Link>
                <span className={styles.activityMeta}>
                  {item.detail} · {formatDateTime(item.at)}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
