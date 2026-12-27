import { Link, useNavigate } from 'react-router-dom';
import { Card } from '../../components/ui/Card';
import { useI18n } from '../../i18n';
import { analyzeLatestHref, pickAnalyzeTarget } from '../games/nextStep';
import { ImportPanel } from '../import/ImportPanel';
import { profileHandleLabel } from '../settings/profileHandle';
import { OnboardingFeatures } from './OnboardingFeatures';
import { TodayReviewCard } from './TodayReviewCard';
import { buildHomePracticeStats, type HomeSnapshot } from './homeData';
import styles from './Home.module.css';

export interface HomeOnboardingProps {
  snapshot: HomeSnapshot;
  importCompleted: boolean;
  onImportingChange: (syncing: boolean) => void;
  onImportCompleted: () => void;
  onContinue: () => void;
}

export function HomeOnboarding({
  snapshot,
  importCompleted,
  onImportingChange,
  onImportCompleted,
  onContinue,
}: HomeOnboardingProps) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const stats = buildHomePracticeStats(snapshot);
  const profile = snapshot.profile;
  const handleLabel = profileHandleLabel(profile);
  const syncedHandles: string[] = [];
  if (profile) {
    if (profile.chesscomUsername !== '' && profile.lastSyncedAt !== null) {
      syncedHandles.push(`@${profile.chesscomUsername}`);
    }
    if (
      profile.lichessUsername !== undefined &&
      profile.lichessUsername !== '' &&
      (profile.lichessLastSyncedAt ?? null) !== null
    ) {
      syncedHandles.push(`@${profile.lichessUsername}`);
    }
  }
  const syncedWithNoGames = syncedHandles.length > 0;
  // A zero-result import keeps importCompleted false so this guidance stays visible.
  const showEmptyNotice = syncedWithNoGames && snapshot.games.length === 0 && !importCompleted;
  const analyzeTarget = pickAnalyzeTarget({
    games: snapshot.games,
    analyses: snapshot.analyses,
  });

  return (
    <>
      <Card
        variant="ink"
        className={styles.heroCard}
        role="region"
        aria-label={t('home.onboarding.getStarted')}
      >
        <span className={styles.overlineOnInk}>{t('home.onboarding.getStarted')}</span>
        <h2 className={styles.heroTitle}>
          {handleLabel
            ? t('home.onboarding.hero.titleWithHandle')
            : t('home.onboarding.hero.title')}
        </h2>
        <p className={styles.heroText}>
          {handleLabel ? t('home.onboarding.hero.textWithHandle') : t('home.onboarding.hero.text')}
        </p>
      </Card>

      {showEmptyNotice && (
        <p className={styles.emptyNotice} role="status">
          {t('home.onboarding.emptyNotice', { handles: syncedHandles.join(' & ') })}
        </p>
      )}

      <Card className={styles.connectCard} aria-labelledby="import-games-heading">
        <div className={styles.connectCopy}>
          <span className={styles.kicker}>{t('home.onboarding.stepKicker')}</span>
          <h2 id="import-games-heading" className={styles.sectionTitle}>
            {t('home.onboarding.importTitle')}
          </h2>
          <p className={styles.sectionText}>{t('home.onboarding.importText')}</p>
        </div>
        <ImportPanel
          profile={profile}
          variant="onboarding"
          analyzeGameId={analyzeTarget?.gameId ?? null}
          browseLabel={t('home.onboarding.goToDashboard')}
          onOpenGame={(gameId) => navigate(analyzeLatestHref(gameId))}
          onBrowseLibrary={snapshot.games.length > 0 ? onContinue : undefined}
          onImported={onImportCompleted}
          onBusyChange={onImportingChange}
        />
      </Card>

      <Card className={styles.stepsCard} aria-labelledby="how-it-works-heading">
        <h2 id="how-it-works-heading" className={styles.sectionTitle}>
          {t('home.onboarding.howItWorks')}
        </h2>
        <ol className={styles.stepsList}>
          <li className={styles.stepItem}>
            <span className={styles.stepNumber} aria-hidden="true">
              1
            </span>
            <div>
              <h3 className={styles.stepTitle}>{t('home.onboarding.steps.import.title')}</h3>
              <p className={styles.stepText}>{t('home.onboarding.steps.import.text')}</p>
            </div>
          </li>
          <li className={styles.stepItem}>
            <span className={styles.stepNumber} aria-hidden="true">
              2
            </span>
            <div>
              <h3 className={styles.stepTitle}>{t('home.onboarding.steps.analyze.title')}</h3>
              <p className={styles.stepText}>{t('home.onboarding.steps.analyze.text')}</p>
            </div>
          </li>
          <li className={styles.stepItem}>
            <span className={styles.stepNumber} aria-hidden="true">
              3
            </span>
            <div>
              <h3 className={styles.stepTitle}>{t('home.onboarding.steps.practice.title')}</h3>
              <p className={styles.stepText}>{t('home.onboarding.steps.practice.text')}</p>
              {snapshot.puzzles.length > 0 && (
                <Link to="/lessons" className={styles.stepLink}>
                  {t('home.onboarding.browseLessons')}
                </Link>
              )}
            </div>
          </li>
        </ol>
      </Card>

      <OnboardingFeatures />

      {snapshot.puzzles.length > 0 && (
        <TodayReviewCard
          dueCount={stats.dueCount}
          weakest={stats.weakest}
          puzzlesSolved={stats.puzzlesSolved}
          puzzleAttempts={stats.puzzleAttempts}
        />
      )}
    </>
  );
}
