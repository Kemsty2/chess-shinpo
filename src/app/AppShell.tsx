import { useEffect, useRef, useState, type ComponentType, type SVGProps } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { Logo } from '../components/brand/Logo';
import { Chip } from '../components/ui/Chip';
import { cx } from '../components/ui/cx';
import {
  BoardIcon,
  HomeIcon,
  ProgressIcon,
  PuzzleIcon,
  SettingsIcon,
} from '../components/ui/icons';
import { ThemeToggle } from './ThemeToggle';
import { routeMeta } from './routes';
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
  { to: '/puzzles', label: 'Practice', Icon: PuzzleIcon },
  { to: '/progress', label: 'Progress', Icon: ProgressIcon },
];

function isPracticePath(pathname: string): boolean {
  return pathname === '/lessons' || pathname.startsWith('/lessons/');
}

export function AppShell() {
  const { pathname } = useLocation();
  const { title, announcement } = routeMeta(pathname);
  const lastAnnouncedPath = useRef(pathname);
  const [routeAnnouncement, setRouteAnnouncement] = useState('');

  useEffect(() => {
    window.scrollTo(0, 0);
    document.title = title;
    if (lastAnnouncedPath.current === pathname) return;
    lastAnnouncedPath.current = pathname;
    setRouteAnnouncement(announcement);
  }, [pathname, title, announcement]);

  return (
    <div className={styles.shell}>
      <a className={styles.skipLink} href="#main-content">
        Skip to content
      </a>
      <div className="sr-only" aria-live="polite" aria-atomic="true" data-route-announcer="">
        {routeAnnouncement}
      </div>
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
                className={({ isActive }) =>
                  cx(
                    styles.navLink,
                    (isActive || (to === '/puzzles' && isPracticePath(pathname))) &&
                      styles.navLinkActive,
                  )
                }
              >
                {label}
              </NavLink>
            ))}
          </nav>
          <div className={styles.headerActions}>
            <Chip tone="green" className={styles.statusChip}>
              Local-only
            </Chip>
            <NavLink
              to="/settings"
              aria-label="Settings"
              title="Settings"
              className={({ isActive }) =>
                cx(styles.headerIconLink, isActive && styles.headerIconLinkActive)
              }
            >
              <SettingsIcon />
            </NavLink>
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
            className={({ isActive }) =>
              cx(
                styles.bottomTab,
                (isActive || (to === '/puzzles' && isPracticePath(pathname))) &&
                  styles.bottomTabActive,
              )
            }
          >
            <Icon />
            <span className="sr-only">{label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
