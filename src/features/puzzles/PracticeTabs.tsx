import { NavLink } from 'react-router-dom';
import { cx } from '../../components/ui/cx';
import styles from './PracticeTabs.module.css';

export function PracticeTabs() {
  return (
    <nav className={styles.tabs} aria-label="Practice sections">
      <NavLink
        to="/puzzles"
        className={({ isActive }) => cx(styles.tab, isActive && styles.tabActive)}
      >
        Puzzles
      </NavLink>
      <NavLink
        to="/lessons"
        className={({ isActive }) => cx(styles.tab, isActive && styles.tabActive)}
      >
        Lessons
      </NavLink>
    </nav>
  );
}
