import { Link, useNavigate, useParams } from 'react-router-dom';
import { Board, type BoardArrow } from '../../components/chess/Board';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState, ErrorState, Skeleton } from '../../components/ui/Feedback';
import { IconButton } from '../../components/ui/IconButton';
import { ChevronLeftIcon } from '../../components/ui/icons';
import { SeverityBadge } from '../../components/ui/SeverityBadge';
import { parseUciMove } from '../analysis/uci';
import { formatMoveLabel, isSevereClassification } from '../review/review';
import { explainPuzzle } from './answer';
import { THEME_LESSONS } from './lessonContent';
import { getThemeExamples, summarizeThemes } from './summary';
import { isPuzzleTheme, THEME_LABELS } from './types';
import { usePuzzleLibrary } from './usePuzzleLibrary';
import styles from './Lessons.module.css';

export function LessonDetailPage() {
  const navigate = useNavigate();
  const { theme: rawTheme } = useParams();
  const { puzzles, games, now, loading, error, retry } = usePuzzleLibrary();
  const theme = isPuzzleTheme(rawTheme) ? rawTheme : null;

  const backButton = (
    <IconButton label="Back to lessons" onClick={() => navigate('/lessons')}>
      <ChevronLeftIcon />
    </IconButton>
  );

  if (loading) {
    return (
      <div className={styles.page}>
        <div className={styles.loadingBlock} role="status">
          <span className="sr-only">Loading lesson…</span>
          <Skeleton width="52%" height={28} />
          <Skeleton width="100%" height={220} />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className={styles.page}>
        <div className={styles.detailTop}>{backButton}</div>
        <ErrorState
          title="Couldn't load this lesson"
          description={error}
          retryLabel="Try again"
          onRetry={retry}
        />
      </div>
    );
  }

  if (!theme) {
    return (
      <div className={styles.page}>
        <div className={styles.detailTop}>{backButton}</div>
        <EmptyState
          title="Theme not found"
          description="That lesson theme does not exist. Browse the lesson list to pick another."
          action={
            <Button variant="secondary" onClick={() => navigate('/lessons')}>
              Browse lessons
            </Button>
          }
        />
      </div>
    );
  }

  const allPuzzles = puzzles ?? [];
  const summary = summarizeThemes(allPuzzles, now).find((entry) => entry.theme === theme);
  const examples = getThemeExamples(allPuzzles, theme, 4);

  if (!summary || examples.length === 0) {
    return (
      <div className={styles.page}>
        <div className={styles.detailTop}>{backButton}</div>
        <EmptyState
          title="No examples yet"
          description="Analyze a game with this mistake to see examples and practice this theme."
          action={
            <Button variant="secondary" onClick={() => navigate('/lessons')}>
              All lessons
            </Button>
          }
        />
      </div>
    );
  }

  const lesson = THEME_LESSONS[theme];
  const label = THEME_LABELS[theme];

  return (
    <div className={styles.page}>
      <div className={styles.detailTop}>
        {backButton}
        <span className={styles.kicker}>Lesson</span>
      </div>

      <Card variant="ink" className={styles.heroCard}>
        <span className={styles.overlineOnInk}>{lesson.overline}</span>
        <h1 className={styles.heroTitle}>{label}</h1>
        <dl className={styles.heroStats}>
          <div className={styles.heroStat}>
            <dt>Your mistakes</dt>
            <dd>{summary.count}</dd>
          </div>
          <div className={styles.heroStat}>
            <dt>Average loss</dt>
            <dd>{Math.round(summary.averageDrop)}%</dd>
          </div>
          <div className={styles.heroStat}>
            <dt>Mastery</dt>
            <dd>{summary.mastery}%</dd>
          </div>
        </dl>
        <div className={styles.heroActions}>
          <Button variant="accent" onClick={() => navigate(`/puzzles/play?theme=${theme}`)}>
            Drill this theme
          </Button>
        </div>
      </Card>

      <Card variant="surface" className={styles.conceptCard}>
        <h2 className={styles.sectionTitle}>Concept</h2>
        <p className={styles.conceptText}>{lesson.concept}</p>
        <ul className={styles.tipList}>
          {lesson.tips.map((tip) => (
            <li key={tip}>{tip}</li>
          ))}
        </ul>
      </Card>

      <section className={styles.examplesSection} aria-label="Your examples">
        <h2 className={styles.sectionTitle}>Your examples</h2>
        <ul className={styles.exampleList} aria-label="Lesson examples">
          {examples.map((example) => {
            const sourceGame = games?.get(example.gameId);
            const best = parseUciMove(example.bestMove);
            const played = parseUciMove(example.playedMove);
            const arrows: BoardArrow[] = [];
            if (best) arrows.push({ from: best.from, to: best.to, tone: 'best' });
            if (played && example.playedMove !== example.bestMove) {
              arrows.push({ from: played.from, to: played.to, tone: 'mistake' });
            }
            return (
              <li key={example.id}>
                <article className={styles.exampleCard}>
                  <Board
                    fen={example.fen}
                    orientation={example.sideToMove === 'b' ? 'black' : 'white'}
                    arrows={arrows}
                    ariaLabel={`Example position from move ${example.moveNumber}`}
                    className={styles.exampleBoard}
                  />
                  <div className={styles.exampleBody}>
                    <div className={styles.exampleHead}>
                      {isSevereClassification(example.classification) && (
                        <SeverityBadge severity={example.classification} />
                      )}
                      <span className={styles.exampleMove}>
                        {formatMoveLabel({
                          color: example.sideToMove,
                          moveNumber: example.moveNumber,
                          san: example.playedMoveSan,
                        })}
                      </span>
                    </div>
                    <p className={styles.exampleExplain}>{explainPuzzle(example)}</p>
                    <p className={styles.exampleBest}>Best: {example.bestMoveSan}</p>
                    <Link
                      to={`/games/${encodeURIComponent(example.gameId)}`}
                      className={styles.exampleLink}
                    >
                      {sourceGame
                        ? `${sourceGame.white.username} vs. ${sourceGame.black.username}`
                        : 'Open game review'}
                    </Link>
                  </div>
                </article>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
