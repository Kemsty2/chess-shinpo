import { Link, useNavigate, useParams } from 'react-router-dom';
import { Board, type BoardArrow } from '../../components/chess/Board';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState, ErrorState, Skeleton } from '../../components/ui/Feedback';
import { IconButton } from '../../components/ui/IconButton';
import { ChevronLeftIcon } from '../../components/ui/icons';
import { SeverityBadge } from '../../components/ui/SeverityBadge';
import { useI18n } from '../../i18n';
import { parseUciMove } from '../analysis/uci';
import { formatMoveLabel, isSevereClassification } from '../review/review';
import { explainPuzzle } from './answer';
import { THEME_LESSONS } from './lessonContent';
import { getThemeExamples, summarizeThemes } from './summary';
import { isPuzzleTheme, THEME_LABELS } from './types';
import { usePuzzleLibrary } from './usePuzzleLibrary';
import styles from './Lessons.module.css';

export function LessonDetailPage() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { theme: rawTheme } = useParams();
  const { puzzles, games, now, loading, error, retry } = usePuzzleLibrary();
  const theme = isPuzzleTheme(rawTheme) ? rawTheme : null;

  const backButton = (
    <IconButton
      label={t('puzzles.lessonDetail.backToLessons')}
      onClick={() => navigate('/lessons')}
    >
      <ChevronLeftIcon />
    </IconButton>
  );

  if (loading) {
    return (
      <div className={styles.page}>
        <div className={styles.loadingBlock} role="status">
          <span className="sr-only">{t('puzzles.lessonDetail.loading')}</span>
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
          title={t('puzzles.lessonDetail.errorTitle')}
          description={error}
          retryLabel={t('puzzles.errors.tryAgain')}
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
          title={t('puzzles.lessonDetail.themeNotFoundTitle')}
          description={t('puzzles.lessonDetail.themeNotFoundDescription')}
          action={
            <Button variant="secondary" onClick={() => navigate('/lessons')}>
              {t('puzzles.actions.browseLessons')}
            </Button>
          }
        />
      </div>
    );
  }

  const allPuzzles = (puzzles ?? []).filter((puzzle) => puzzle.origin !== 'generated');
  const summary = summarizeThemes(allPuzzles, now).find((entry) => entry.theme === theme);
  const examples = getThemeExamples(allPuzzles, theme, 4);

  if (!summary || examples.length === 0) {
    return (
      <div className={styles.page}>
        <div className={styles.detailTop}>{backButton}</div>
        <EmptyState
          title={t('puzzles.lessonDetail.noExamplesTitle')}
          description={t('puzzles.lessonDetail.noExamplesDescription')}
          action={
            <Button variant="secondary" onClick={() => navigate('/lessons')}>
              {t('puzzles.lessonDetail.allLessons')}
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
        <span className={styles.kicker}>{t('puzzles.lessonDetail.kicker')}</span>
      </div>

      <Card variant="ink" className={styles.heroCard}>
        <span className={styles.overlineOnInk}>{lesson.overline}</span>
        <h1 className={styles.heroTitle}>{label}</h1>
        <dl className={styles.heroStats}>
          <div className={styles.heroStat}>
            <dt>{t('puzzles.lessonDetail.yourMistakes')}</dt>
            <dd>{summary.count}</dd>
          </div>
          <div className={styles.heroStat}>
            <dt>{t('puzzles.lessonDetail.averageLoss')}</dt>
            <dd>{Math.round(summary.averageDrop)}%</dd>
          </div>
          <div className={styles.heroStat}>
            <dt>{t('puzzles.lessonDetail.mastery')}</dt>
            <dd>{summary.mastery}%</dd>
          </div>
        </dl>
        <div className={styles.heroActions}>
          <Button variant="accent" onClick={() => navigate(`/puzzles/play?theme=${theme}`)}>
            {t('puzzles.lessonDetail.drillTheme')}
          </Button>
        </div>
      </Card>

      <Card variant="surface" className={styles.conceptCard}>
        <h2 className={styles.sectionTitle}>{t('puzzles.lessonDetail.conceptTitle')}</h2>
        <p className={styles.conceptText}>{lesson.concept}</p>
        <ul className={styles.tipList}>
          {lesson.tips.map((tip) => (
            <li key={tip}>{tip}</li>
          ))}
        </ul>
      </Card>

      <section
        className={styles.examplesSection}
        aria-label={t('puzzles.lessonDetail.examplesTitle')}
      >
        <h2 className={styles.sectionTitle}>{t('puzzles.lessonDetail.examplesTitle')}</h2>
        <ul className={styles.exampleList} aria-label={t('puzzles.lessonDetail.examplesListLabel')}>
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
                    ariaLabel={t('puzzles.lessonDetail.examplePosition', {
                      move: example.moveNumber,
                    })}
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
                    <p className={styles.exampleBest}>
                      {t('puzzles.lessonDetail.bestPrefix', { move: example.bestMoveSan })}
                    </p>
                    <Link
                      to={`/games/${encodeURIComponent(example.gameId)}`}
                      className={styles.exampleLink}
                    >
                      {sourceGame
                        ? `${sourceGame.white.username} vs. ${sourceGame.black.username}`
                        : t('puzzles.lessonDetail.openGameReview')}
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
