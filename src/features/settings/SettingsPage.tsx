import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { useTheme } from '../../app/useTheme';
import type { ThemePreference } from '../../app/theme-context';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Skeleton } from '../../components/ui/Feedback';
import { PageHeader } from '../../components/ui/PageHeader';
import { Pill } from '../../components/ui/Pill';
import { listAnalyses } from '../../db/analysisRepositories';
import { getProfile, listLibraryGames } from '../../db/repositories';
import { resetSettings, saveSettings } from '../../db/settingsRepositories';
import { analyzeLatestHref, pickAnalyzeTarget } from '../games/nextStep';
import { ImportPanel } from '../import/ImportPanel';
import { BackupSection } from './BackupSection';
import { ClearDataSection } from './ClearDataSection';
import { StorageSection } from './StorageSection';
import { errorMessage } from './errorMessage';
import { profileHandles } from './profileHandle';
import {
  ANALYSIS_DEPTH_OPTIONS,
  DEFAULT_SETTINGS,
  MAX_THRESHOLD,
  MIN_THRESHOLD,
  THRESHOLD_FIELDS,
  THRESHOLD_LABELS,
  parseThresholdForm,
  type AppSettings,
  type ThresholdFormErrors,
  type ThresholdFormValues,
} from './model';
import { useSettings } from './useSettings';
import styles from './Settings.module.css';

const DEPTH_NAMES: Record<number, string> = { 12: 'Quick', 18: 'Deep' };

const DEPTH_HINTS: Record<number, string> = {
  12: 'Balanced — most games finish in seconds.',
  18: 'Slower and sharper — best for key games.',
};

const THEME_OPTIONS: Array<{ value: ThemePreference; label: string }> = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

function valuesFromSettings(settings: AppSettings): ThresholdFormValues {
  return {
    excellent: String(settings.thresholds.excellent),
    inaccuracy: String(settings.thresholds.inaccuracy),
    mistake: String(settings.thresholds.mistake),
    miss: String(settings.thresholds.miss),
    blunder: String(settings.thresholds.blunder),
  };
}

function depthName(depth: number): string {
  return DEPTH_NAMES[depth] ?? `Depth ${depth}`;
}

export function SettingsPage() {
  const navigate = useNavigate();
  const { settings, loaded } = useSettings();
  const profile = useLiveQuery(async () => (await getProfile()) ?? null, []);
  const analyzeTarget = useLiveQuery(async () => {
    const [games, analyses] = await Promise.all([listLibraryGames(), listAnalyses()]);
    return pickAnalyzeTarget({ games, analyses });
  }, []);
  const { theme, preference, setPreference } = useTheme();

  const [thresholdValues, setThresholdValues] = useState<ThresholdFormValues>(() =>
    valuesFromSettings(settings),
  );
  const [fieldErrors, setFieldErrors] = useState<ThresholdFormErrors>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savingDepth, setSavingDepth] = useState(false);

  // Re-sync the threshold inputs when saved settings change (load, reset, import, save).
  const thresholdsKey = `${settings.thresholds.excellent}:${settings.thresholds.inaccuracy}:${settings.thresholds.mistake}:${settings.thresholds.miss}:${settings.thresholds.blunder}`;
  const [syncedThresholdsKey, setSyncedThresholdsKey] = useState(thresholdsKey);
  if (loaded && syncedThresholdsKey !== thresholdsKey) {
    setSyncedThresholdsKey(thresholdsKey);
    setThresholdValues(valuesFromSettings(settings));
  }

  const handleDepthChange = async (depth: number) => {
    if (savingDepth || depth === settings.analysisDepth) return;
    setNotice(null);
    setError(null);
    setSavingDepth(true);
    try {
      await saveSettings({ analysisDepth: depth, thresholds: settings.thresholds });
      setNotice('Analysis defaults saved.');
    } catch (saveError) {
      setError(errorMessage(saveError, 'Could not save analysis defaults.'));
    } finally {
      setSavingDepth(false);
    }
  };

  const handleThresholdsSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setNotice(null);
    setError(null);
    const parsed = parseThresholdForm(thresholdValues);
    setFieldErrors(parsed.errors);
    if (!parsed.thresholds) {
      setError(parsed.errors.general ?? null);
      return;
    }
    try {
      await saveSettings({ analysisDepth: settings.analysisDepth, thresholds: parsed.thresholds });
      setNotice('Thresholds saved.');
    } catch (saveError) {
      setError(errorMessage(saveError, 'Could not save thresholds.'));
    }
  };

  const handleReset = async () => {
    setNotice(null);
    setError(null);
    setFieldErrors({});
    try {
      await resetSettings();
      setThresholdValues(valuesFromSettings(DEFAULT_SETTINGS));
      setNotice('Analysis defaults restored.');
    } catch (resetError) {
      setError(errorMessage(resetError, 'Could not restore defaults.'));
    }
  };

  if (!loaded || profile === undefined) {
    return (
      <div className={styles.page}>
        <PageHeader
          overline="Preferences"
          title="Settings"
          description="Manage your game sources, analysis defaults, appearance, backups and local storage."
        />
        <div className={styles.loading} role="status">
          <Skeleton width="40%" height={22} />
          <Skeleton width="100%" height={140} />
          <Skeleton width="100%" height={96} />
          <span className="sr-only">Loading settings…</span>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <PageHeader
        overline="Preferences"
        title="Settings"
        description="Manage your game sources, analysis defaults, appearance, backups and local storage."
      />

      <section className={styles.accountSection} aria-labelledby="account-heading">
        <div>
          <h2 id="account-heading" className={styles.sectionTitle}>
            Accounts &amp; import
          </h2>
          <p className={styles.sectionText}>
            {profileHandles(profile).length > 0
              ? `Linked as ${profileHandles(profile).join(', ')}. Sync public games or import a PGN export below.`
              : 'No account linked yet. Sync a public chess.com or Lichess username, or import a PGN file.'}
          </p>
        </div>
        <ImportPanel
          profile={profile}
          analyzeGameId={analyzeTarget?.gameId ?? null}
          onOpenGame={(gameId) => navigate(analyzeLatestHref(gameId))}
          onBrowseLibrary={() => navigate('/games')}
        />
      </section>

      <Card className={styles.section} aria-labelledby="analysis-heading">
        <div>
          <h2 id="analysis-heading" className={styles.sectionTitle}>
            Analysis defaults
          </h2>
          <p className={styles.sectionText}>
            Stockfish reviews run locally with these defaults. Existing analyses keep the depth and
            thresholds they were run with.
          </p>
        </div>

        <div>
          <span id="depth-label" className={styles.fieldLabel}>
            Analysis depth
          </span>
          <div className={styles.pillRow} role="group" aria-labelledby="depth-label">
            {ANALYSIS_DEPTH_OPTIONS.map((depth) => (
              <Pill
                key={depth}
                active={settings.analysisDepth === depth}
                disabled={savingDepth}
                onClick={() => void handleDepthChange(depth)}
              >
                {depthName(depth)} · depth {depth}
              </Pill>
            ))}
          </div>
          <p className={styles.hint}>{DEPTH_HINTS[settings.analysisDepth] ?? ''}</p>
        </div>

        <form className={styles.form} onSubmit={handleThresholdsSubmit} noValidate>
          <fieldset className={styles.thresholdFieldset}>
            <legend className={styles.fieldLabel}>Classification thresholds (win % drop)</legend>
            <div className={styles.thresholdGrid}>
              {THRESHOLD_FIELDS.map((field) => {
                const fieldError = fieldErrors[field];
                const inputId = `threshold-${field}`;
                const errorId = `${inputId}-error`;
                return (
                  <div key={field} className={styles.field}>
                    <label htmlFor={inputId} className={styles.inputLabel}>
                      {THRESHOLD_LABELS[field]}
                    </label>
                    <input
                      id={inputId}
                      name={field}
                      type="number"
                      inputMode="numeric"
                      min={MIN_THRESHOLD}
                      max={MAX_THRESHOLD}
                      step={1}
                      className={styles.input}
                      value={thresholdValues[field]}
                      onChange={(event) => {
                        const value = event.target.value;
                        setThresholdValues((previous) => ({ ...previous, [field]: value }));
                        if (fieldError) {
                          setFieldErrors((previous) => ({ ...previous, [field]: undefined }));
                        }
                      }}
                      aria-invalid={fieldError ? 'true' : undefined}
                      aria-describedby={fieldError ? errorId : undefined}
                    />
                    {fieldError && (
                      <p id={errorId} className={styles.fieldError}>
                        {fieldError}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
            <p className={styles.hint}>
              Win-percentage drop thresholds separate Excellent, Good, Inaccuracy, Mistake, Miss and
              Blunder. Brilliant, Great, Tricky, Best and Book are also detected from tactics and
              opening theory. Thresholds must increase: excellent &lt;= inaccuracy &lt; mistake &lt;
              blunder, with miss between mistake and blunder.
            </p>
          </fieldset>
          <div className={styles.actions}>
            <Button type="submit" variant="primary">
              Save thresholds
            </Button>
            <Button variant="ghost" onClick={() => void handleReset()}>
              Restore defaults
            </Button>
          </div>
        </form>

        {error && (
          <p className={styles.errorBanner} role="alert">
            {error}
          </p>
        )}
        {notice && (
          <p className={styles.successBanner} role="status">
            {notice}
          </p>
        )}
      </Card>

      <Card className={styles.section} aria-labelledby="appearance-heading">
        <div>
          <h2 id="appearance-heading" className={styles.sectionTitle}>
            Appearance
          </h2>
          <p className={styles.sectionText}>
            Choose Clubhouse light, Night Club dark, or follow your device setting.
          </p>
        </div>
        <div className={styles.pillRow} role="group" aria-label="Theme preference">
          {THEME_OPTIONS.map((option) => (
            <Pill
              key={option.value}
              active={preference === option.value}
              onClick={() => setPreference(option.value)}
            >
              {option.label}
            </Pill>
          ))}
        </div>
        <p className={styles.hint}>
          Currently showing {theme === 'dark' ? 'Night Club (dark)' : 'Clubhouse (light)'}.
        </p>
      </Card>

      <BackupSection />
      <StorageSection />
      <ClearDataSection />
    </div>
  );
}
