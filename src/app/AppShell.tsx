import { useEffect, type ComponentType, type SVGProps } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { Logo } from '../components/brand/Logo';
import { Chip } from '../components/ui/Chip';
import { cx } from '../components/ui/cx';
import { BoardIcon, HomeIcon, ProgressIcon, PuzzleIcon } from '../components/ui/icons';
import { ThemeToggle } from './ThemeToggle';
import styles from './AppShell.module.css';

type NavIcon = ComponentType<SVGProps<SVGSVGElement>>;

interface NavItem {
  to: string;
  label: string;
  end?: boolean;
  Icon: NavIcon;
}

const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Home', end: true, Icon: HomeIcon },
  { to: '/games', label: 'Games', Icon: BoardIcon },
  { to: '/puzzles', label: 'Puzzles', Icon: PuzzleIcon },
  { to: '/progress', label: 'Progress', Icon: ProgressIcon },
];

export function AppShell() {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className={styles.shell}>
      <a className={styles.skipLink} href="#main-content">
        Skip to content
      </a>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <Link to="/" className={styles.brandLink} aria-label="Chess Shinpo — home">
            <Logo />
          </Link>
          <nav className={styles.topNav} aria-label="Primary">
            {NAV_ITEMS.map(({ to, label, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) => cx(styles.navLink, isActive && styles.navLinkActive)}
              >
                {label}
              </NavLink>
            ))}
          </nav>
          <div className={styles.headerActions}>
            <Chip tone="green" className={styles.statusChip}>
              Local-only
            </Chip>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main id="main-content" className={styles.main} tabIndex={-1}>
        <Outlet />
      </main>

      <nav className={styles.bottomNav} aria-label="Primary mobile">
        {NAV_ITEMS.map(({ to, label, end, Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            aria-label={label}
            className={({ isActive }) => cx(styles.bottomTab, isActive && styles.bottomTabActive)}
          >
            <Icon />
            <span className="sr-only">{label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
