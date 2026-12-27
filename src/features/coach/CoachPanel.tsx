import { useId, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { Chip } from '../../components/ui/Chip';
import { useI18n, type TranslationKey } from '../../i18n';
import { formatAccuracy } from '../review/review';
import { formatDateTime } from '../games/format';
import { generateCoachBatch, MAX_GENERATION_COUNT } from './generate';
import { CoachError, type CoachErrorCode } from './types';
import { THEME_LABELS, PUZZLE_THEMES, type PuzzleTheme } from '../puzzles/types';
import { useCoachLibrary } from './useCoachLibrary';
import styles from './Coach.module.css';

type FocusValue = 'auto' | PuzzleTheme;

const COUNT_OPTIONS = [3, 5, 8] as const;

const ERROR_KEYS: Record<CoachErrorCode, TranslationKey> = {
  llm_not_configured: 'coach.errors.llm_not_configured',
  llm_rate_limited: 'coach.errors.llm_rate_limited',
  llm_timeout: 'coach.errors.llm_timeout',
  llm_upstream_error: 'coach.errors.llm_upstream_error',
  llm_invalid_response: 'coach.errors.llm_invalid_response',
  invalid_request: 'coach.errors.invalid_request',
  request_failed: 'coach.errors.request_failed',
  network_error: 'coach.errors.network_error',
  no_valid_puzzles: 'coach.errors.no_valid_puzzles',
};

export function CoachPanel() {
  const { t, locale } = useI18n();
  const navigate = useNavigate();
  const { profile, lessons, loading, error } = useCoachLibrary();
  const formId = useId();
  const [count, setCount] = useState('5');
  const [focus, setFocus] = useState<FocusValue>('auto');
  const [generating, setGenerating] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [skipped, setSkipped] = useState(0);
  const [generateError, setGenerateError] = useState<string | null>(null);

  const handleGenerate = async () => {
    if (!profile) return;
    setGenerating(true);
    setNotice(null);
    setSkipped(0);
    setGenerateError(null);
    const parsedCount = Math.min(MAX_GENERATION_COUNT, Math.max(1, Number(count) || 5));
    const themes: PuzzleTheme[] =
      focus === 'auto'
        ? profile.weakThemes.length > 0
          ? profile.weakThemes.slice(0, 2)
          : ['positional']
        : [focus];
    try {
      const report = await generateCoachBatch({
        count: parsedCount,
        themes,
        locale,
        profile,
      });
      setNotice(t('coach.panel.success', { count: report.puzzles.length }));
      setSkipped(report.skipped.length);
    } catch (caught) {
      const key: TranslationKey =
        caught instanceof CoachError ? ERROR_KEYS[caught.code] : 'coach.errors.request_failed';
      setGenerateError(t(key));
    } finally {
      setGenerating(false);
    }
  };

  const themeOptions: PuzzleTheme[] =
    profile && profile.themes.length > 0
      ? profile.themes.map((entry) => entry.theme)
      : [...PUZZLE_THEMES];

  return (
    <section className={styles.panel} aria-labelledby="coach-heading">
      <div className={styles.head}>
        <span className={styles.kicker}>{t('coach.panel.overline')}</span>
        <h2 id="coach-heading" className={styles.title}>
          {t('coach.panel.title')}
        </h2>
        <p className={styles.description}>{t('coach.panel.description')}</p>
      </div>

      {loading && (
        <p className={styles.status} role="status">
          {t('coach.panel.loading')}
        </p>
      )}

      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}

      {profile && (
        <>
          {profile.analyzedGames === 0 ? (
            <div className={styles.emptyBlock}>
              <h3 className={styles.emptyTitle}>{t('coach.panel.noAnalysisTitle')}</h3>
              <p className={styles.emptyText}>{t('coach.panel.noAnalysisDescription')}</p>
              <Button variant="primary" onClick={() => navigate('/games')}>
                {t('coach.panel.analyzeGames')}
              </Button>
            </div>
          ) : (
            <>
              <dl className={styles.stats}>
                <div className={styles.stat}>
                  <dt>
                    {t('coach.panel.analyzedSummary', {
                      analyzed: profile.analyzedGames,
                      total: profile.totalGames,
                    })}
                  </dt>
                  <dd className={styles.statValue}>{profile.analyzedGames}</dd>
                </div>
                <div className={styles.stat}>
                  <dt>{t('coach.panel.accuracy')}</dt>
                  <dd className={styles.statValue}>{formatAccuracy(profile.averageAccuracy)}</dd>
                </div>
                <div className={styles.stat}>
                  <dt>{t('coach.panel.blunderRate')}</dt>
                  <dd className={styles.statValue}>
                    {profile.blunderRate === null ? '—' : `${profile.blunderRate.toFixed(1)}%`}
                  </dd>
                </div>
              </dl>

              <div className={styles.weaknessBlock}>
                <h3 className={styles.sectionTitle}>{t('coach.panel.weaknesses')}</h3>
                {profile.themes.length > 0 ? (
                  <ul className={styles.weaknessList}>
                    {profile.themes.slice(0, 3).map((entry) => (
                      <li key={entry.theme} className={styles.weaknessItem}>
                        <Chip tone="coral">{THEME_LABELS[entry.theme]}</Chip>
                        <span className={styles.weaknessDetail}>
                          {t('coach.panel.weaknessDetail', {
                            loss: Math.round(entry.averageLoss),
                            count: entry.mistakes,
                          })}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className={styles.emptyText}>{t('coach.panel.noWeaknessYet')}</p>
                )}
              </div>

              <fieldset className={styles.form}>
                <legend className={styles.sectionTitle}>{t('coach.panel.formLegend')}</legend>
                <div className={styles.fields}>
                  <div className={styles.field}>
                    <label htmlFor={`${formId}-count`} className={styles.label}>
                      {t('coach.panel.countLabel')}
                    </label>
                    <select
                      id={`${formId}-count`}
                      className={styles.select}
                      value={count}
                      onChange={(event) => setCount(event.target.value)}
                    >
                      {COUNT_OPTIONS.map((option) => (
                        <option key={option} value={option}>
                          {option}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className={styles.field}>
                    <label htmlFor={`${formId}-focus`} className={styles.label}>
                      {t('coach.panel.focusLabel')}
                    </label>
                    <select
                      id={`${formId}-focus`}
                      className={styles.select}
                      value={focus}
                      onChange={(event) => setFocus(event.target.value as FocusValue)}
                    >
                      <option value="auto">{t('coach.panel.focusAuto')}</option>
                      {themeOptions.map((theme) => (
                        <option key={theme} value={theme}>
                          {THEME_LABELS[theme]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <p className={styles.privacy}>{t('coach.panel.randomLengthNote')}</p>
                <p className={styles.privacy}>{t('coach.panel.privacyNote')}</p>
                <div className={styles.actions}>
                  <Button
                    variant="accent"
                    loading={generating}
                    disabled={generating}
                    onClick={() => void handleGenerate()}
                  >
                    {generating ? t('coach.panel.generating') : t('coach.panel.generate')}
                  </Button>
                </div>
              </fieldset>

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
            </>
          )}
        </>
      )}

      {lessons !== undefined && (
        <div className={styles.history}>
          <h3 className={styles.sectionTitle}>{t('coach.panel.historyTitle')}</h3>
          {lessons.length === 0 ? (
            <p className={styles.emptyText}>{t('coach.panel.historyEmpty')}</p>
          ) : (
            <ul className={styles.lessonList}>
              {lessons.map((lesson) => (
                <li key={lesson.id}>
                  <Link
                    to={`/lessons/ai/${encodeURIComponent(lesson.id)}`}
                    className={styles.lessonCard}
                  >
                    <div className={styles.lessonHead}>
                      <Chip tone="coral">{THEME_LABELS[lesson.theme]}</Chip>
                      <span className={styles.lessonDate}>
                        {t('coach.panel.createdAt', { date: formatDateTime(lesson.createdAt) })}
                      </span>
                    </div>
                    <h4 className={styles.lessonTitle}>{lesson.title}</h4>
                    <p className={styles.lessonSummary}>{lesson.summary}</p>
                    <span className={styles.lessonMeta}>
                      {t('coach.panel.puzzleCount', { count: lesson.puzzleIds.length })} ·{' '}
                      {t('coach.panel.openLesson')} →
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
