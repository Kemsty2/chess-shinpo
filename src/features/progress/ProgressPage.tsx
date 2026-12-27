import { Link, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState, Skeleton } from '../../components/ui/Feedback';
import { ProgressIcon } from '../../components/ui/icons';
import { PageHeader } from '../../components/ui/PageHeader';
import { ProgressBar } from '../../components/ui/ProgressBar';
import { getMoveEvalsForGames, listAnalyses } from '../../db/analysisRepositories';
import { listPuzzles, listReviewEvents } from '../../db/puzzleRepositories';
import { getProfile, listAllGames } from '../../db/repositories';
import { useI18n } from '../../i18n';
import type { TranslationKey } from '../../i18n';
import { pickNextStep, type NextStep } from '../games/nextStep';
import { summarizeThemes } from '../puzzles/summary';
import { THEME_LABELS } from '../puzzles/types';
import {
  buildAccuracyTrend,
  buildRecentActivity,
  computeBlunderRateByPhase,
  computeProgressStats,
  getUserMoves,
  type GamePhase,
} from './stats';
import { TrendChart } from './TrendChart';
import styles from './ProgressPage.module.css';

const PHASE_LABEL_KEYS: Record<GamePhase, TranslationKey> = {
  opening: 'progress.phases.opening',
  middlegame: 'progress.phases.middlegame',
  endgame: 'progress.phases.endgame',
};

const NEXT_STEP_KEYS: Record<NextStep['status'], TranslationKey> = {
  connect: 'progress.nextStep.connect',
  sync: 'progress.nextStep.sync',
  analyze: 'progress.nextStep.analyze',
  review: 'progress.nextStep.review',
};

function formatPercent(value: number | null, digits = 0): string {
  if (value === null) return '—';
  return `${value.toFixed(digits)}%`;
}

function formatActivityDate(timestampMs: number, locale: 'en' | 'fr'): string {
  return new Intl.DateTimeFormat(locale === 'fr' ? 'fr-FR' : 'en', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(timestampMs));
}

export function ProgressPage() {
  const navigate = useNavigate();
  const { t, locale } = useI18n();
  const snapshot = useLiveQuery(async () => {
    const [profile, analyses, events, games, puzzles] = await Promise.all([
      getProfile(),
      listAnalyses(),
      listReviewEvents(),
      listAllGames(),
      listPuzzles(),
    ]);
    const doneIds = analyses
      .filter((analysis) => analysis.status === 'done')
      .map((analysis) => analysis.gameId);
    const moves = await getMoveEvalsForGames(doneIds);
    return { profile, analyses, events, games, puzzles, moves, now: Date.now() };
  }, []);

  const header = (
    <PageHeader
      overline={t('progress.header.overline')}
      title={t('progress.header.title')}
      description={t('progress.header.description')}
    />
  );

  if (snapshot === undefined) {
    return (
      <div className={styles.page}>
        {header}
        <div className={styles.loadingBlock} role="status">
          <span className="sr-only">{t('progress.loading')}</span>
          <Skeleton width="100%" height={96} />
          <Skeleton width="100%" height={180} />
        </div>
      </div>
    );
  }

  const allAnalyses = snapshot.analyses;
  const doneAnalyses = allAnalyses.filter((analysis) => analysis.status === 'done');
  const allGames = snapshot.games;
  const allPuzzles = snapshot.puzzles;
  const reviewEvents = snapshot.events;
  const moveEvals = snapshot.moves;

  if (doneAnalyses.length === 0) {
    const nextStep = pickNextStep({
      hasProfile: snapshot.profile !== null,
      games: allGames,
      analyses: allAnalyses,
    });
    return (
      <div className={styles.page}>
        {header}
        <EmptyState
          icon={<ProgressIcon />}
          title={t('progress.empty.title')}
          description={t('progress.empty.description')}
          action={
            <Button variant="accent" onClick={() => navigate(nextStep.href)}>
              {t(NEXT_STEP_KEYS[nextStep.status])}
            </Button>
          }
        />
      </div>
    );
  }

  const now = snapshot.now;
  const trend = buildAccuracyTrend(doneAnalyses, allGames);
  const stats = computeProgressStats({
    analyses: allAnalyses,
    games: allGames,
    puzzles: allPuzzles,
    events: reviewEvents,
    moves: moveEvals,
    now,
  });
  const userMoves = getUserMoves(moveEvals, allGames);
  const phases = computeBlunderRateByPhase(userMoves);
  const summaries = summarizeThemes(allPuzzles, now);
  const recent = buildRecentActivity(doneAnalyses, allGames, reviewEvents, 6);

  return (
    <div className={styles.page}>
      {header}

      <section className={styles.statsStrip} aria-label={t('progress.summary.label')}>
        <Card variant="ink" className={styles.statCard}>
          <span className={styles.statLabel}>{t('progress.summary.accuracy')}</span>
          <span className={styles.statValue}>{formatPercent(stats.averageAccuracy, 1)}</span>
          <span className={styles.statHint}>
            {t('progress.summary.accuracyHint', { count: Math.min(10, trend.length) })}
          </span>
        </Card>
        <Card variant="surface" className={styles.statCard}>
          <span className={styles.statLabel}>{t('progress.summary.blunderRate')}</span>
          <span className={styles.statValue}>{formatPercent(stats.blunderRate)}</span>
          <span className={styles.statHint}>{t('progress.summary.blunderRateHint')}</span>
        </Card>
        <Card variant="surface" className={styles.statCard}>
          <span className={styles.statLabel}>{t('progress.summary.puzzlesSolved')}</span>
          <span className={styles.statValue}>{stats.puzzlesSolved}</span>
          <span className={styles.statHint}>
            {stats.solveRate !== null
              ? t('progress.summary.puzzleAttemptsWithRate', {
                  count: stats.puzzleAttempts,
                  rate: formatPercent(stats.solveRate),
                })
              : t('progress.summary.puzzleAttempts', { count: stats.puzzleAttempts })}
          </span>
        </Card>
        <Card variant="surface" className={styles.statCard}>
          <span className={styles.statLabel}>{t('progress.summary.streak')}</span>
          <span className={styles.statValue}>{stats.streakDays}</span>
          <span className={styles.statHint}>
            {t('progress.summary.streakHint', { count: stats.streakDays })}
          </span>
        </Card>
      </section>

      <section className={styles.section} aria-label={t('progress.trend.sectionLabel')}>
        {trend.length > 0 ? (
          <TrendChart points={trend} />
        ) : (
          <p className={styles.mutedText}>{t('progress.trend.empty')}</p>
        )}
      </section>

      <div className={styles.twoColumn}>
        <section className={styles.section} aria-label={t('progress.phaseBlunders.sectionLabel')}>
          <h2 className={styles.sectionTitle}>{t('progress.phaseBlunders.title')}</h2>
          <div className={styles.phaseList}>
            {phases.map((phase) => {
              const phaseLabel = t(PHASE_LABEL_KEYS[phase.phase]);
              return (
                <div key={phase.phase} className={styles.phaseRow}>
                  <div className={styles.rowHead}>
                    <span className={styles.rowLabel}>{phaseLabel}</span>
                    <span className={styles.rowValue}>
                      {phase.rate === null
                        ? t('progress.phaseBlunders.noMoves')
                        : t('progress.phaseBlunders.value', {
                            rate: Math.round(phase.rate),
                            blunders: phase.blunders,
                            moves: phase.moves,
                          })}
                    </span>
                  </div>
                  <ProgressBar
                    value={phase.rate ?? 0}
                    label={t('progress.phaseBlunders.progressLabel', { phase: phaseLabel })}
                  />
                </div>
              );
            })}
          </div>
        </section>

        <section className={styles.section} aria-label={t('progress.mastery.sectionLabel')}>
          <div className={styles.sectionHead}>
            <h2 className={styles.sectionTitle}>{t('progress.mastery.title')}</h2>
            <Button variant="ghost" size="sm" onClick={() => navigate('/lessons')}>
              {t('progress.mastery.allLessons')}
            </Button>
          </div>
          {summaries.length === 0 ? (
            <p className={styles.mutedText}>{t('progress.mastery.empty')}</p>
          ) : (
            <ul className={styles.masteryList} aria-label={t('progress.mastery.listLabel')}>
              {summaries.map((summary) => (
                <li key={summary.theme} className={styles.masteryRow}>
                  <div className={styles.rowHead}>
                    <span className={styles.rowLabel}>{THEME_LABELS[summary.theme]}</span>
                    <span className={styles.rowValue}>{summary.mastery}%</span>
                  </div>
                  <ProgressBar
                    value={summary.mastery}
                    label={t('progress.mastery.progressLabel', {
                      theme: THEME_LABELS[summary.theme],
                    })}
                  />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className={styles.section} aria-label={t('progress.activity.sectionLabel')}>
        <h2 className={styles.sectionTitle}>{t('progress.activity.title')}</h2>
        {recent.length === 0 ? (
          <p className={styles.mutedText}>{t('progress.activity.empty')}</p>
        ) : (
          <ul className={styles.activityList} aria-label={t('progress.activity.listLabel')}>
            {recent.map((item) => (
              <li key={item.id} className={styles.activityRow}>
                <span className={styles.activityKind} data-kind={item.kind}>
                  {item.kind === 'analysis'
                    ? t('progress.activity.kind.analysis')
                    : t('progress.activity.kind.review')}
                </span>
                <Link to={item.href} className={styles.activityLink}>
                  {item.title}
                </Link>
                <span className={styles.activityDetail}>{item.detail}</span>
                <span className={styles.activityDate}>{formatActivityDate(item.at, locale)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
