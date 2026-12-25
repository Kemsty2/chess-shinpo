import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Chip } from '../components/ui/Chip';
import { PageHeader } from '../components/ui/PageHeader';
import { ProgressBar } from '../components/ui/ProgressBar';
import { ArrowRightIcon, CheckIcon } from '../components/ui/icons';
import { getGameCount, getProfile } from '../db/repositories';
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

const COMPLETED_PHASES = 5;

export function HomePage() {
  const navigate = useNavigate();
  const profile = useLiveQuery(async () => (await getProfile()) ?? null, []);
  const gameCount = useLiveQuery(
    async () => (profile ? getGameCount(profile.chesscomUsername) : 0),
    [profile],
  );
  const count = gameCount ?? 0;
  const hasGames = Boolean(profile) && count > 0;
  const gameWord = count === 1 ? 'game' : 'games';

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
              ? 'Open your library to replay games, analyze them locally with Stockfish, and review the mistakes that swung the game. Mistake-driven puzzles and lessons come next.'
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
          <span className={styles.kicker}>PWA</span>
          <h3 className={styles.featureTitle}>Installable shell</h3>
          <p className={styles.featureText}>
            Manifest, icons, service worker and offline app shell generated by Vite PWA.
          </p>
          <div className={styles.chips}>
            <Chip tone="coral">Offline-ready</Chip>
            <Chip>Self-hosted fonts</Chip>
          </div>
        </Card>
      </section>
    </div>
  );
}
