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
import { useBatchAnalysis } from '../features/analysis/batchAnalysisContext';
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

/** Shared active check so Practice is announced as current on Lessons routes too. */
function isNavActive(to: string, pathname: string, end?: boolean): boolean {
  if (to === '/puzzles' && isPracticePath(pathname)) return true;
  return end ? pathname === to : pathname === to || pathname.startsWith(`${to}/`);
}

export function AppShell() {
  const { pathname } = useLocation();
  const { state: batchState } = useBatchAnalysis();
  const { title, announcement } = routeMeta(pathname);
  const batchProgress = batchState.progress;
  const batchProcessed = batchProgress?.processed ?? 0;
  const batchTotal = batchProgress?.total ?? 0;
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
            {NAV_ITEMS.map(({ to, label, end }) => {
              const active = isNavActive(to, pathname, end);
              return (
                <Link
                  key={to}
                  to={to}
                  aria-current={active ? 'page' : undefined}
                  className={cx(styles.navLink, active && styles.navLinkActive)}
                >
                  {label}
                </Link>
              );
            })}
          </nav>
          <div className={styles.headerActions}>
            {batchState.status === 'running' && (
              <Link
                to="/games"
                className={styles.batchLink}
                aria-label={`Batch analysis running: ${batchProcessed} of ${batchTotal} games done`}
              >
                <span className={styles.batchLinkDot} aria-hidden="true" />
                <span className={styles.batchLinkText}>Analyzing </span>
                <span>
                  {batchProcessed}/{batchTotal}
                </span>
              </Link>
            )}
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
        {NAV_ITEMS.map(({ to, label, end, Icon }) => {
          const active = isNavActive(to, pathname, end);
          return (
            <Link
              key={to}
              to={to}
              aria-label={label}
              aria-current={active ? 'page' : undefined}
              className={cx(styles.bottomTab, active && styles.bottomTabActive)}
            >
              <Icon />
              <span className="sr-only">{label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
