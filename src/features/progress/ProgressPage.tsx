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
import { formatDateTime } from '../games/format';
import { pickNextStep } from '../games/nextStep';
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

const PHASE_LABELS: Record<GamePhase, string> = {
  opening: 'Opening',
  middlegame: 'Middlegame',
  endgame: 'Endgame',
};

function formatPercent(value: number | null, digits = 0): string {
  if (value === null) return '—';
  return `${value.toFixed(digits)}%`;
}

export function ProgressPage() {
  const navigate = useNavigate();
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
      overline="Trends"
      title="Your progress"
      description="Track accuracy, blunder rate by phase, and mastery across your mistake themes."
    />
  );

  if (snapshot === undefined) {
    return (
      <div className={styles.page}>
        {header}
        <div className={styles.loadingBlock} role="status">
          <span className="sr-only">Loading progress…</span>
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
          title="No progress data yet"
          description="Analyze your first game to see accuracy trends, blunder rate by phase, and theme mastery."
          action={
            <Button variant="accent" onClick={() => navigate(nextStep.href)}>
              {nextStep.actionLabel}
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

      <section className={styles.statsStrip} aria-label="Progress summary">
        <Card variant="ink" className={styles.statCard}>
          <span className={styles.statLabel}>Accuracy</span>
          <span className={styles.statValue}>{formatPercent(stats.averageAccuracy, 1)}</span>
          <span className={styles.statHint}>
            Average of last {Math.min(10, trend.length)} {trend.length === 1 ? 'game' : 'games'}
          </span>
        </Card>
        <Card variant="surface" className={styles.statCard}>
          <span className={styles.statLabel}>Blunder rate</span>
          <span className={styles.statValue}>{formatPercent(stats.blunderRate)}</span>
          <span className={styles.statHint}>Your moves in analyzed games</span>
        </Card>
        <Card variant="surface" className={styles.statCard}>
          <span className={styles.statLabel}>Puzzles solved</span>
          <span className={styles.statValue}>{stats.puzzlesSolved}</span>
          <span className={styles.statHint}>
            {stats.puzzleAttempts} {stats.puzzleAttempts === 1 ? 'attempt' : 'attempts'}
            {stats.solveRate !== null ? ` · ${formatPercent(stats.solveRate)}` : ''}
          </span>
        </Card>
        <Card variant="surface" className={styles.statCard}>
          <span className={styles.statLabel}>Streak</span>
          <span className={styles.statValue}>{stats.streakDays}</span>
          <span className={styles.statHint}>
            {stats.streakDays === 1 ? 'Active day' : 'Consecutive active days'}
          </span>
        </Card>
      </section>

      <section className={styles.section} aria-label="Accuracy trend overview">
        {trend.length > 0 ? (
          <TrendChart points={trend} />
        ) : (
          <p className={styles.mutedText}>Accuracy chart appears once a game has a score.</p>
        )}
      </section>

      <div className={styles.twoColumn}>
        <section className={styles.section} aria-label="Blunder rate by phase">
          <h2 className={styles.sectionTitle}>Blunder rate by phase</h2>
          <div className={styles.phaseList}>
            {phases.map((phase) => (
              <div key={phase.phase} className={styles.phaseRow}>
                <div className={styles.rowHead}>
                  <span className={styles.rowLabel}>{PHASE_LABELS[phase.phase]}</span>
                  <span className={styles.rowValue}>
                    {phase.rate === null
                      ? 'No moves'
                      : `${Math.round(phase.rate)}% (${phase.blunders}/${phase.moves})`}
                  </span>
                </div>
                <ProgressBar
                  value={phase.rate ?? 0}
                  label={`${PHASE_LABELS[phase.phase]} blunder rate`}
                />
              </div>
            ))}
          </div>
        </section>

        <section className={styles.section} aria-label="Theme mastery overview">
          <div className={styles.sectionHead}>
            <h2 className={styles.sectionTitle}>Theme mastery</h2>
            <Button variant="ghost" size="sm" onClick={() => navigate('/lessons')}>
              All lessons
            </Button>
          </div>
          {summaries.length === 0 ? (
            <p className={styles.mutedText}>
              No theme data yet. Analyze a game with mistakes to build lessons.
            </p>
          ) : (
            <ul className={styles.masteryList} aria-label="Theme mastery">
              {summaries.map((summary) => (
                <li key={summary.theme} className={styles.masteryRow}>
                  <div className={styles.rowHead}>
                    <span className={styles.rowLabel}>{THEME_LABELS[summary.theme]}</span>
                    <span className={styles.rowValue}>{summary.mastery}%</span>
                  </div>
                  <ProgressBar
                    value={summary.mastery}
                    label={`${THEME_LABELS[summary.theme]} mastery`}
                  />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className={styles.section} aria-label="Recent activity overview">
        <h2 className={styles.sectionTitle}>Recent activity</h2>
        {recent.length === 0 ? (
          <p className={styles.mutedText}>No activity yet.</p>
        ) : (
          <ul className={styles.activityList} aria-label="Recent activity">
            {recent.map((item) => (
              <li key={item.id} className={styles.activityRow}>
                <span className={styles.activityKind} data-kind={item.kind}>
                  {item.kind === 'analysis' ? 'Analysis' : 'Puzzle'}
                </span>
                <Link to={item.href} className={styles.activityLink}>
                  {item.title}
                </Link>
                <span className={styles.activityDetail}>{item.detail}</span>
                <span className={styles.activityDate}>{formatDateTime(item.at)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
