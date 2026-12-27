import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate, useParams } from 'react-router-dom';
import { Board } from '../../components/chess/Board';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState, Skeleton } from '../../components/ui/Feedback';
import { IconButton } from '../../components/ui/IconButton';
import { ChevronLeftIcon } from '../../components/ui/icons';
import { useI18n } from '../../i18n';
import { puzzleBestLineSan } from '../puzzles/answer';
import { THEME_LABELS } from '../puzzles/types';
import { getCoachLesson, listLessonPuzzles } from './coachRepositories';
import { localizedLessonContent, localizedPuzzleContent } from './content';
import type { CoachLessonEntity, PuzzleEntity } from '../../db/database';
import styles from './Coach.module.css';

interface LessonData {
  lesson: CoachLessonEntity | null;
  puzzles: PuzzleEntity[];
}

export function GeneratedLessonPage() {
  const { t, locale } = useI18n();
  const navigate = useNavigate();
  const { lessonId } = useParams();
  const data = useLiveQuery<LessonData | undefined>(async () => {
    if (!lessonId) return { lesson: null, puzzles: [] };
    const lesson = await getCoachLesson(lessonId);
    if (!lesson) return { lesson: null, puzzles: [] };
    const puzzles = await listLessonPuzzles(lessonId);
    return { lesson, puzzles };
  }, [lessonId]);

  const backButton = (
    <IconButton label={t('coach.lesson.backToLessons')} onClick={() => navigate('/lessons')}>
      <ChevronLeftIcon />
    </IconButton>
  );

  if (data === undefined) {
    return (
      <div className={styles.detailPage}>
        <div className={styles.loadingBlock} role="status">
          <span className="sr-only">{t('coach.lesson.loading')}</span>
          <Skeleton width="52%" height={28} />
          <Skeleton width="100%" height={220} />
        </div>
      </div>
    );
  }

  if (!data.lesson) {
    return (
      <div className={styles.detailPage}>
        <div className={styles.detailTop}>{backButton}</div>
        <EmptyState
          title={t('coach.lesson.notFoundTitle')}
          description={t('coach.lesson.notFoundDescription')}
          action={
            <Button variant="secondary" onClick={() => navigate('/lessons')}>
              {t('coach.lesson.backToLessons')}
            </Button>
          }
        />
      </div>
    );
  }

  const { lesson, puzzles } = data;
  const content = localizedLessonContent(lesson, locale);
  const themeLabel = THEME_LABELS[lesson.theme];
  const moveLengths = puzzles.map((puzzle) => Math.max(1, Math.ceil(puzzle.bestLine.length / 2)));
  const minMoves = moveLengths.length > 0 ? Math.min(...moveLengths) : lesson.moveCount;
  const maxMoves = moveLengths.length > 0 ? Math.max(...moveLengths) : lesson.moveCount;
  const moveCountLabel =
    minMoves === maxMoves
      ? t('coach.lesson.moveCount', { count: maxMoves })
      : t('coach.lesson.moveCountRange', { min: minMoves, max: maxMoves });

  return (
    <div className={styles.detailPage}>
      <div className={styles.detailTop}>
        {backButton}
        <span className={styles.kicker}>{t('coach.lesson.kicker')}</span>
      </div>

      <Card variant="ink" className={styles.heroCard}>
        <span className={styles.overlineOnInk}>{t('coach.lesson.overline')}</span>
        <h1 className={styles.heroTitle}>{content.title}</h1>
        <p className={styles.heroSummary}>{content.summary}</p>
        <div className={styles.heroMeta}>
          <span>{themeLabel}</span>
          <span>·</span>
          <span>{t('coach.lesson.puzzleCount', { count: puzzles.length })}</span>
          <span>·</span>
          <span>{moveCountLabel}</span>
        </div>
        {puzzles.length > 0 && (
          <div className={styles.actions}>
            <Button
              variant="accent"
              onClick={() => navigate(`/puzzles/play?lesson=${encodeURIComponent(lesson.id)}`)}
            >
              {t('coach.lesson.practice')}
            </Button>
          </div>
        )}
      </Card>

      <section className={styles.conceptCard} aria-labelledby="ai-lesson-concept">
        <h2 id="ai-lesson-concept" className={styles.sectionTitle}>
          {t('coach.lesson.conceptTitle')}
        </h2>
        <p className={styles.conceptText}>{content.concept}</p>
        <ul className={styles.tipList}>
          {content.tips.map((tip, index) => (
            <li key={`${index}-${tip}`}>{tip}</li>
          ))}
        </ul>
      </section>

      {puzzles.length === 0 ? (
        <EmptyState
          title={t('coach.lesson.emptyTitle')}
          description={t('coach.lesson.emptyDescription')}
        />
      ) : (
        <section className={styles.examplesSection} aria-labelledby="ai-lesson-puzzles">
          <h2 id="ai-lesson-puzzles" className={styles.sectionTitle}>
            {t('coach.lesson.examplesTitle')}
          </h2>
          <ul className={styles.exampleList} aria-label={t('coach.lesson.examplesListLabel')}>
            {puzzles.map((puzzle, index) => {
              const solution = puzzleBestLineSan(puzzle).join(' ');
              const puzzleContent = localizedPuzzleContent(puzzle, locale);
              return (
                <li key={puzzle.id}>
                  <article className={styles.exampleCard}>
                    <Board
                      fen={puzzle.fen}
                      orientation={puzzle.sideToMove === 'b' ? 'black' : 'white'}
                      ariaLabel={t('coach.lesson.examplePosition', { index: index + 1 })}
                      className={styles.exampleBoard}
                    />
                    <div className={styles.exampleBody}>
                      {puzzleContent.title && (
                        <h3 className={styles.exampleTitle}>{puzzleContent.title}</h3>
                      )}
                      {puzzleContent.explanation && (
                        <p className={styles.exampleText}>{puzzleContent.explanation}</p>
                      )}
                      {solution !== '' && (
                        <p className={styles.exampleSolution}>
                          {t('coach.lesson.solution', { line: solution })}
                        </p>
                      )}
                    </div>
                  </article>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
