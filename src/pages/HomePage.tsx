import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Skeleton } from '../components/ui/Feedback';
import { PageHeader } from '../components/ui/PageHeader';
import { HomeDashboard } from '../features/home/HomeDashboard';
import { HomeOnboarding } from '../features/home/HomeOnboarding';
import { loadHomeSnapshot } from '../features/home/homeData';
import { profileHandleLabel } from '../features/settings/profileHandle';
import { useI18n } from '../i18n';
import styles from '../features/home/Home.module.css';

export function HomePage() {
  const { t } = useI18n();
  const snapshot = useLiveQuery(async () => loadHomeSnapshot(), []);
  const [importing, setImporting] = useState(false);
  const [importCompleted, setImportCompleted] = useState(false);
  const [onboardingPinned, setOnboardingPinned] = useState(false);
  const profile = snapshot?.profile ?? null;
  const handleLabel = profileHandleLabel(profile);
  const hasGames = (snapshot?.games.length ?? 0) > 0;
  const title =
    hasGames && handleLabel
      ? t('home.page.title.welcomeBackWithHandle', { handle: handleLabel })
      : hasGames
        ? t('home.page.title.welcomeBack')
        : t('home.page.title.welcome');
  const description = hasGames
    ? t('home.page.description.returning')
    : t('home.page.description.new');
  // Keep onboarding mounted while an import is running or after it settles
  // with a banner (success, partial-sync error, or zero results). Without the
  // pin, saved games from a partial sync make `hasGames` true and unmount the
  // panel along with its error message and Retry button. The user explicitly
  // leaves via "Go to dashboard" (onContinue).
  const showOnboarding =
    snapshot !== undefined && (!hasGames || importing || importCompleted || onboardingPinned);

  const handleImportingChange = (busy: boolean) => {
    setImporting(busy);
    if (busy) setOnboardingPinned(true);
  };

  const continueToDashboard = () => {
    setImportCompleted(false);
    setOnboardingPinned(false);
    setImporting(false);
  };

  return (
    <div className={styles.page}>
      <PageHeader overline={t('home.page.overline')} title={title} description={description} />
      {snapshot === undefined ? (
        <div className={styles.loadingBlock} role="status">
          <div className={styles.loadingHeroRow}>
            <Skeleton width="100%" height={260} />
            <Skeleton width="100%" height={260} />
          </div>
          <div className={styles.loadingStatsRow}>
            <Skeleton width="100%" height={100} />
            <Skeleton width="100%" height={100} />
            <Skeleton width="100%" height={100} />
            <Skeleton width="100%" height={100} />
          </div>
          <Skeleton width="100%" height={160} />
          <span className="sr-only">{t('home.page.loading')}</span>
        </div>
      ) : showOnboarding ? (
        <HomeOnboarding
          snapshot={snapshot}
          importCompleted={importCompleted}
          onImportingChange={handleImportingChange}
          onImportCompleted={() => setImportCompleted(true)}
          onContinue={continueToDashboard}
        />
      ) : (
        <HomeDashboard snapshot={snapshot} />
      )}
    </div>
  );
}
