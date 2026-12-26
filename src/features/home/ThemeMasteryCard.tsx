import { useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ProgressBar } from '../../components/ui/ProgressBar';
import type { ThemeSummary } from '../puzzles/summary';
import { THEME_LABELS } from '../puzzles/types';
import styles from './HomeWidgets.module.css';

export function ThemeMasteryCard({
  themes,
  weakest,
}: {
  themes: ThemeSummary[];
  weakest: ThemeSummary;
}) {
  const navigate = useNavigate();
  const visible = themes.slice(0, 3);

  return (
    <Card className={styles.themeCard} role="region" aria-label="Weakest themes">
      <div>
        <span className={styles.kicker}>Focus areas</span>
        <h2 className={styles.sectionTitle}>Weakest themes</h2>
      </div>

      <ul className={styles.themeList} aria-label="Theme mastery">
        {visible.map((summary) => {
          const label = THEME_LABELS[summary.theme];
          return (
            <li key={summary.theme} className={styles.themeRow}>
              <div className={styles.themeRowHead}>
                <span className={styles.themeName}>{label}</span>
                <span className={styles.themeValue}>{summary.mastery}%</span>
              </div>
              <ProgressBar value={summary.mastery} label={`${label} mastery`} />
              {summary.theme === weakest.theme && (
                <p className={styles.themeHint}>
                  {summary.count} {summary.count === 1 ? 'mistake' : 'mistakes'} ·{' '}
                  {Math.round(summary.averageDrop)}% avg loss ·{' '}
                  {summary.dueCount > 0 ? `${summary.dueCount} due` : 'caught up'}
                </p>
              )}
            </li>
          );
        })}
      </ul>

      <div className={styles.widgetActions}>
        <Button variant="secondary" size="sm" onClick={() => navigate(`/lessons/${weakest.theme}`)}>
          Open lesson
        </Button>
        <Button variant="ghost" size="sm" onClick={() => navigate('/lessons')}>
          All lessons
        </Button>
      </div>
    </Card>
  );
}
