import { useId, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { LinkButton } from '../../components/ui/LinkButton';
import { Pill } from '../../components/ui/Pill';
import type {
  AnalysisEntity,
  CoachLessonEntity,
  GameEntity,
  MoveEvalEntity,
} from '../../db/database';
import { useI18n } from '../../i18n';
import { formatDateTime } from '../games/format';
import type { PuzzleTheme } from '../puzzles/types';
import { listGameCoachLessons } from './coachRepositories';
import { coachErrorKey } from './errorMessages';
import { generateCoachBatch } from './generate';
import { buildGameWeaknessProfile } from './weaknessProfile';
import { localizedLessonContent } from './content';
import styles from './Coach.module.css';

const COUNT_OPTIONS = [1, 2] as const;
type GamePuzzleCount = (typeof COUNT_OPTIONS)[number];

export interface GameAiPuzzlesProps {
  game: GameEntity;
  analysis: AnalysisEntity;
  moveEvals: MoveEvalEntity[];
}

/**
 * Generates a small batch (1-2) of AI puzzles from one completed game review.
 * Only the game-scoped weakness profile leaves the device.
 */
export function GameAiPuzzles({ game, analysis, moveEvals }: GameAiPuzzlesProps) {
  const { t, locale } = useI18n();
  const headingId = useId();
  const countLabelId = useId();
  const [count, setCount] = useState<GamePuzzleCount>(1);
  const [generating, setGenerating] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [skipped, setSkipped] = useState(0);
  const [generateError, setGenerateError] = useState<string | null>(null);
  const lessons = useLiveQuery<CoachLessonEntity[]>(() => listGameCoachLessons(game.id), [game.id]);

  const handleGenerate = async () => {
    if (generating) return;
    setGenerating(true);
    setNotice(null);
    setSkipped(0);
    setGenerateError(null);
    try {
      const profile = buildGameWeaknessProfile(game, analysis, moveEvals);
      const themes: PuzzleTheme[] =
        profile.weakThemes.length > 0 ? profile.weakThemes.slice(0, 2) : ['positional'];
      const report = await generateCoachBatch({
        count,
        themes,
        locale,
        profile,
        gameId: game.id,
      });
      setNotice(t('coach.game.success', { count: report.puzzles.length }));
      setSkipped(report.skipped.length);
    } catch (caught) {
      setGenerateError(t(coachErrorKey(caught)));
    } finally {
      setGenerating(false);
    }
  };

  return (
    <section className={styles.gamePanel} aria-labelledby={headingId}>
      <div className={styles.gamePanelHead}>
        <h2 id={headingId} className={styles.gamePanelTitle}>
          {t('coach.game.title')}
        </h2>
        <p className={styles.gamePanelText}>{t('coach.game.description')}</p>
      </div>

      <div className={styles.gameControls}>
        <div className={styles.gameCountGroup} role="group" aria-labelledby={countLabelId}>
          <span id={countLabelId} className={styles.gameCountLabel}>
            {t('coach.game.countLabel')}
          </span>
          {COUNT_OPTIONS.map((option) => (
            <Pill key={option} active={count === option} onClick={() => setCount(option)}>
              {t('coach.game.countOption', { count: option })}
            </Pill>
          ))}
        </div>
        <Button
          variant="accent"
          loading={generating}
          disabled={generating}
          onClick={() => void handleGenerate()}
        >
          {generating ? t('coach.game.generating') : t('coach.game.generate')}
        </Button>
      </div>
      <p className={styles.gamePrivacy}>{t('coach.game.privacyNote')}</p>

      {notice && (
        <div className={styles.notice} role="status">
          <p>{notice}</p>
          {skipped > 0 && (
            <p className={styles.skipped}>{t('coach.panel.skipped', { count: skipped })}</p>
          )}
        </div>
      )}
      {generateError && (
        <p className={styles.error} role="alert">
          {generateError}
        </p>
      )}

      {lessons && lessons.length > 0 && (
        <div className={styles.gameHistory}>
          <h3 className={styles.gameHistoryTitle}>{t('coach.game.lessonsTitle')}</h3>
          <ul className={styles.gameLessonList}>
            {lessons.map((lesson) => {
              const content = localizedLessonContent(lesson, locale);
              return (
                <li key={lesson.id} className={styles.gameLessonItem}>
                  <Link
                    to={`/lessons/ai/${encodeURIComponent(lesson.id)}`}
                    className={styles.lessonCard}
                  >
                    <div className={styles.lessonHead}>
                      <span className={styles.lessonTitle}>{content.title}</span>
                      <span className={styles.lessonDate}>
                        {t('coach.panel.createdAt', { date: formatDateTime(lesson.createdAt) })}
                      </span>
                    </div>
                    <span className={styles.lessonMeta}>
                      {t('coach.panel.puzzleCount', { count: lesson.puzzleIds.length })} ·{' '}
                      {t('coach.game.openLesson')} →
                    </span>
                  </Link>
                  <LinkButton
                    to={`/puzzles/play?lesson=${encodeURIComponent(lesson.id)}`}
                    variant="secondary"
                    size="sm"
                    className={styles.gamePracticeLink}
                  >
                    {t('coach.game.practice')}
                  </LinkButton>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
