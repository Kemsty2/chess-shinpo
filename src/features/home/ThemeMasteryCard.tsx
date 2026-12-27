import { useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ProgressBar } from '../../components/ui/ProgressBar';
import { useI18n } from '../../i18n';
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
  const { t } = useI18n();
  const navigate = useNavigate();
  const visible = themes.slice(0, 3);

  return (
    <Card className={styles.themeCard} role="region" aria-label={t('home.themes.title')}>
      <div>
        <span className={styles.kicker}>{t('home.themes.kicker')}</span>
        <h2 className={styles.sectionTitle}>{t('home.themes.title')}</h2>
      </div>

      <ul className={styles.themeList} aria-label={t('home.themes.listLabel')}>
        {visible.map((summary) => {
          const label = THEME_LABELS[summary.theme];
          return (
            <li key={summary.theme} className={styles.themeRow}>
              <div className={styles.themeRowHead}>
                <span className={styles.themeName}>{label}</span>
                <span className={styles.themeValue}>{summary.mastery}%</span>
              </div>
              <ProgressBar
                value={summary.mastery}
                label={t('home.themes.masteryLabel', { theme: label })}
              />
              {summary.theme === weakest.theme && (
                <p className={styles.themeHint}>
                  {t('home.themes.weakestHint', {
                    mistakes: t('home.themes.mistakeCount', { count: summary.count }),
                    drop: Math.round(summary.averageDrop),
                    due:
                      summary.dueCount > 0
                        ? t('home.themes.dueCount', { count: summary.dueCount })
                        : t('home.themes.caughtUp'),
                  })}
                </p>
              )}
            </li>
          );
        })}
      </ul>

      <div className={styles.widgetActions}>
        <Button variant="secondary" size="sm" onClick={() => navigate(`/lessons/${weakest.theme}`)}>
          {t('home.themes.openLesson')}
        </Button>
        <Button variant="ghost" size="sm" onClick={() => navigate('/lessons')}>
          {t('home.themes.allLessons')}
        </Button>
      </div>
    </Card>
  );
}
