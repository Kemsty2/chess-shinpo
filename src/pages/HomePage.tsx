import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Chip } from '../components/ui/Chip';
import { PageHeader } from '../components/ui/PageHeader';
import { ProgressBar } from '../components/ui/ProgressBar';
import { ArrowRightIcon, CheckIcon } from '../components/ui/icons';
import { listPuzzles } from '../db/puzzleRepositories';
import { getGameCount, getProfile } from '../db/repositories';
import { isPuzzleDue } from '../features/puzzles/srs';
import { summarizeThemes, weakestTheme } from '../features/puzzles/summary';
import { THEME_LABELS } from '../features/puzzles/types';
import styles from './pages.module.css';

const PHASES = [
  'Design system & preview',
  'App shell & primitives',
  'Import & game viewer',
  'Engine analysis',
  'Game review UI',
  'Puzzles & lessons',
  'Polish & release',
] as const;

const COMPLETED_PHASES = 6;

export function HomePage() {
  const navigate = useNavigate();
  const profile = useLiveQuery(async () => (await getProfile()) ?? null, []);
  const gameCount = useLiveQuery(
    async () => (profile ? getGameCount(profile.chesscomUsername) : 0),
    [profile],
  );
  const puzzleSnapshot = useLiveQuery(
    async () => ({ puzzles: await listPuzzles(), now: Date.now() }),
    [],
  );
  const puzzles = puzzleSnapshot?.puzzles;
  const count = gameCount ?? 0;
  const hasGames = Boolean(profile) && count > 0;
  const gameWord = count === 1 ? 'game' : 'games';
  const now = puzzleSnapshot?.now ?? 0;
  const reviewSummaries = puzzles ? summarizeThemes(puzzles, now) : [];
  const weakest = weakestTheme(reviewSummaries);
  const dueCount = puzzles ? puzzles.filter((puzzle) => isPuzzleDue(puzzle, now)).length : 0;

  return (
    <div className={styles.page}>
      <PageHeader
        overline="Chess study"
        title="Welcome to Chess Shinpo"
        description="Review your chess.com games, see where you lost ground, and practice the exact positions you got wrong."
      />

      <section className={styles.heroGrid} aria-label="Library overview">
        <Card variant="ink" className={styles.heroCard}>
          <span className={styles.overlineOnInk}>{profile ? 'Your library' : 'Get started'}</span>
          <h2 className={styles.heroTitle}>
            {hasGames
              ? `${count} ${gameWord} ready to explore.`
              : profile
                ? 'Your library is ready for its first game.'
                : 'Turn your last game into your next lesson.'}
          </h2>
          <p className={styles.heroText}>
            {hasGames
              ? 'Open your library to replay games, analyze them locally with Stockfish, review the mistakes that swung the game, and drill the exact positions you got wrong.'
              : 'Sync your public chess.com games, analyze them locally with Stockfish, and review your mistakes move by move.'}
          </p>
          <div className={styles.heroActions}>
            <Button
              variant="accent"
              onClick={() => navigate('/games')}
              iconRight={<ArrowRightIcon />}
            >
              {hasGames ? 'Browse games' : 'Go to games'}
            </Button>
          </div>
        </Card>

        <Card variant="surface" className={styles.progressCard}>
          <span className={styles.kicker}>Build progress</span>
          <div className={styles.phaseRow}>
            <span className={styles.scoreNumber}>{COMPLETED_PHASES}</span>
            <span className={styles.phaseOf}>of {PHASES.length} phases</span>
          </div>
          <ProgressBar
            value={(COMPLETED_PHASES / PHASES.length) * 100}
            label={`Build progress: ${COMPLETED_PHASES} of ${PHASES.length} phases`}
          />
          <ul className={styles.phaseList}>
            {PHASES.map((phase, index) => {
              const done = index < COMPLETED_PHASES;
              const current = index === COMPLETED_PHASES;
              return (
                <li
                  key={phase}
                  className={done ? styles.phaseDone : current ? styles.phaseCurrent : undefined}
                >
                  <span className={styles.phaseDot} aria-hidden="true">
                    {done ? <CheckIcon width={10} height={10} /> : null}
                  </span>
                  {phase}
                </li>
              );
            })}
          </ul>
        </Card>
      </section>

      {puzzles && puzzles.length > 0 && (
        <Card variant="coral" className={styles.reviewCard} aria-label="Today's review">
          <div className={styles.reviewCopy}>
            <span className={styles.kickerOnCoral}>Today&apos;s review</span>
            <h2 className={styles.reviewTitle}>
              {dueCount > 0
                ? `${dueCount} ${dueCount === 1 ? 'puzzle' : 'puzzles'} due`
                : "You're caught up"}
            </h2>
            <p className={styles.reviewText}>
              {weakest
                ? `Weakest theme: ${THEME_LABELS[weakest.theme]} · ${Math.round(weakest.averageDrop)}% average loss.`
                : 'Review your mistakes from recent games.'}
            </p>
          </div>
          <Button variant="dark" onClick={() => navigate('/puzzles')}>
            {dueCount > 0 ? 'Start due review' : 'Open puzzles'}
          </Button>
        </Card>
      )}

      <section className={styles.featureGrid} aria-label="What is ready">
        <Card className={styles.featureCard}>
          <span className={styles.kicker}>Review</span>
          <h3 className={styles.featureTitle}>Mistake review</h3>
          <p className={styles.featureText}>
            Eval chart, accuracy stats, mistake cards, best-line viewer and board arrows for every
            analyzed game.
          </p>
          <div className={styles.chips}>
            <Chip tone="coral">Game review</Chip>
            <Chip>Board arrows</Chip>
            <Chip>Best line</Chip>
          </div>
        </Card>

        <Card className={styles.featureCard}>
          <span className={styles.kicker}>Library</span>
          <h3 className={styles.featureTitle}>Import &amp; replay</h3>
          <p className={styles.featureText}>
            Chess.com public sync, local IndexedDB storage, filters, and a responsive move-by-move
            game viewer.
          </p>
          <div className={styles.chips}>
            <Chip tone="green">Local-first</Chip>
            <Chip>Move navigation</Chip>
            <Chip>PGN replay</Chip>
          </div>
        </Card>

        <Card className={styles.featureCard}>
          <span className={styles.kicker}>Practice</span>
          <h3 className={styles.featureTitle}>Puzzles &amp; lessons</h3>
          <p className={styles.featureText}>
            Spaced-repetition puzzles built from your mistakes, theme lessons with your own
            examples, and a progress dashboard.
          </p>
          <div className={styles.chips}>
            <Chip tone="coral">Spaced review</Chip>
            <Chip>Theme lessons</Chip>
            <Chip>Progress</Chip>
          </div>
        </Card>
      </section>
    </div>
  );
}
