import { Link, useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ArrowRightIcon } from '../../components/ui/icons';
import { useI18n } from '../../i18n';
import { formatDateTime } from '../games/format';
import type { ActivityItem } from '../progress/stats';
import styles from './HomeWidgets.module.css';

export function ActivityCard({ items }: { items: ActivityItem[] }) {
  const { t } = useI18n();
  const navigate = useNavigate();

  return (
    <Card className={styles.activityCard} aria-labelledby="home-activity-heading">
      <div className={styles.widgetHead}>
        <h2 id="home-activity-heading" className={styles.sectionTitle}>
          {t('home.activity.title')}
        </h2>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => navigate('/progress')}
          iconRight={<ArrowRightIcon />}
        >
          {t('home.shared.progress')}
        </Button>
      </div>

      {items.length === 0 ? (
        <p className={styles.activityEmpty}>{t('home.activity.empty')}</p>
      ) : (
        <ul className={styles.activityList} aria-label={t('home.activity.title')}>
          {items.map((item) => (
            <li key={item.id} className={styles.activityItem}>
              <span className={styles.activityKind} data-kind={item.kind}>
                {item.kind === 'analysis'
                  ? t('home.activity.kind.analysis')
                  : t('home.activity.kind.puzzle')}
              </span>
              <Link to={item.href} className={styles.activityLink}>
                <span className={styles.activityTitle}>{item.title}</span>
                <span className={styles.activityMeta}>
                  {item.detail} · {formatDateTime(item.at)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
