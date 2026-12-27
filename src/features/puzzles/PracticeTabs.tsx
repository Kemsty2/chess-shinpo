import { NavLink } from 'react-router-dom';
import { cx } from '../../components/ui/cx';
import { useI18n } from '../../i18n';
import styles from './PracticeTabs.module.css';

export function PracticeTabs() {
  const { t } = useI18n();
  return (
    <nav className={styles.tabs} aria-label={t('puzzles.practiceTabs.label')}>
      <NavLink
        to="/puzzles"
        className={({ isActive }) => cx(styles.tab, isActive && styles.tabActive)}
      >
        {t('puzzles.practiceTabs.puzzles')}
      </NavLink>
      <NavLink
        to="/lessons"
        className={({ isActive }) => cx(styles.tab, isActive && styles.tabActive)}
      >
        {t('puzzles.practiceTabs.lessons')}
      </NavLink>
    </nav>
  );
}
