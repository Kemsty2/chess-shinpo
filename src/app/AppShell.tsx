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
import { useI18n, type TranslationKey } from '../i18n';
import { ThemeToggle } from './ThemeToggle';
import { routeMeta } from './routes';
import styles from './AppShell.module.css';

type NavIcon = ComponentType<SVGProps<SVGSVGElement>>;

interface NavItem {
  to: string;
  labelKey: TranslationKey;
  end?: boolean;
  Icon: NavIcon;
}

const NAV_ITEMS: NavItem[] = [
  { to: '/', labelKey: 'common.nav.home', end: true, Icon: HomeIcon },
  { to: '/games', labelKey: 'common.nav.games', Icon: BoardIcon },
  { to: '/puzzles', labelKey: 'common.nav.practice', Icon: PuzzleIcon },
  { to: '/progress', labelKey: 'common.nav.progress', Icon: ProgressIcon },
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
  const { t, locale } = useI18n();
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

  useEffect(() => {
    // Re-announce/retitle on locale change without treating it as navigation.
    document.title = title;
  }, [title, locale]);

  return (
    <div className={styles.shell}>
      <a className={styles.skipLink} href="#main-content">
        {t('common.nav.skipToContent')}
      </a>
      <div className="sr-only" aria-live="polite" aria-atomic="true" data-route-announcer="">
        {routeAnnouncement}
      </div>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <Link to="/" className={styles.brandLink} aria-label={t('common.brand.home')}>
            <Logo />
          </Link>
          <nav className={styles.topNav} aria-label={t('common.nav.primary')}>
            {NAV_ITEMS.map(({ to, labelKey, end }) => {
              const active = isNavActive(to, pathname, end);
              return (
                <Link
                  key={to}
                  to={to}
                  aria-current={active ? 'page' : undefined}
                  className={cx(styles.navLink, active && styles.navLinkActive)}
                >
                  {t(labelKey)}
                </Link>
              );
            })}
          </nav>
          <div className={styles.headerActions}>
            {batchState.status === 'running' && (
              <Link
                to="/games"
                className={styles.batchLink}
                aria-label={t('common.nav.batchRunning', {
                  done: batchProcessed,
                  total: batchTotal,
                })}
              >
                <span className={styles.batchLinkDot} aria-hidden="true" />
                <span className={styles.batchLinkText}>{t('common.nav.analyzing')}</span>
                <span>
                  {batchProcessed}/{batchTotal}
                </span>
              </Link>
            )}
            <Chip tone="green" className={styles.statusChip}>
              {t('common.nav.localOnly')}
            </Chip>
            <NavLink
              to="/settings"
              aria-label={t('common.nav.settings')}
              title={t('common.nav.settings')}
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

      <nav className={styles.bottomNav} aria-label={t('common.nav.primaryMobile')}>
        {NAV_ITEMS.map(({ to, labelKey, end, Icon }) => {
          const active = isNavActive(to, pathname, end);
          const label = t(labelKey);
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
