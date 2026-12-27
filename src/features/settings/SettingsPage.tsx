import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { APP_VERSION } from '../../app/appVersion';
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
import { useI18n, type TranslationKey } from '../../i18n';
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

const DEPTH_NAME_KEYS: Partial<Record<number, TranslationKey>> = {
  12: 'settings.analysis.depth.quick',
  18: 'settings.analysis.depth.deep',
};

const DEPTH_HINT_KEYS: Partial<Record<number, TranslationKey>> = {
  12: 'settings.analysis.depth.hintQuick',
  18: 'settings.analysis.depth.hintDeep',
};

const THEME_OPTIONS: Array<{ value: ThemePreference; labelKey: TranslationKey }> = [
  { value: 'system', labelKey: 'settings.appearance.theme.system' },
  { value: 'light', labelKey: 'settings.appearance.theme.light' },
  { value: 'dark', labelKey: 'settings.appearance.theme.dark' },
];

const SECTION_LINKS: Array<{ id: string; labelKey: TranslationKey }> = [
  { id: 'settings-accounts', labelKey: 'settings.sectionNav.accounts' },
  { id: 'settings-analysis', labelKey: 'settings.sectionNav.analysis' },
  { id: 'settings-appearance', labelKey: 'settings.sectionNav.appearance' },
  { id: 'settings-language', labelKey: 'settings.sectionNav.language' },
  { id: 'settings-backup', labelKey: 'settings.sectionNav.backup' },
  { id: 'settings-storage', labelKey: 'settings.sectionNav.storage' },
  { id: 'settings-clear', labelKey: 'settings.sectionNav.clearData' },
  { id: 'settings-about', labelKey: 'settings.sectionNav.about' },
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

export function SettingsPage() {
  const navigate = useNavigate();
  const { t, locale, setLocale, locales } = useI18n();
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
  const [notice, setNotice] = useState<TranslationKey | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savingDepth, setSavingDepth] = useState(false);

  // Re-sync the threshold inputs when saved settings change (load, reset, import, save).
  const thresholdsKey = `${settings.thresholds.excellent}:${settings.thresholds.inaccuracy}:${settings.thresholds.mistake}:${settings.thresholds.miss}:${settings.thresholds.blunder}`;
  const [syncedThresholdsKey, setSyncedThresholdsKey] = useState(thresholdsKey);
  if (loaded && syncedThresholdsKey !== thresholdsKey) {
    setSyncedThresholdsKey(thresholdsKey);
    setThresholdValues(valuesFromSettings(settings));
  }

  const depthName = (depth: number): string => {
    const key = DEPTH_NAME_KEYS[depth];
    return key ? t(key) : t('settings.analysis.depth.fallback', { depth });
  };

  const depthHint = (depth: number): string => {
    const key = DEPTH_HINT_KEYS[depth];
    return key ? t(key) : '';
  };

  const handleDepthChange = async (depth: number) => {
    if (savingDepth || depth === settings.analysisDepth) return;
    setNotice(null);
    setError(null);
    setSavingDepth(true);
    try {
      await saveSettings({ analysisDepth: depth, thresholds: settings.thresholds });
      setNotice('settings.analysis.notices.analysisSaved');
    } catch (saveError) {
      setError(errorMessage(saveError, t('settings.analysis.errors.saveAnalysis')));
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
      setNotice('settings.analysis.notices.thresholdsSaved');
    } catch (saveError) {
      setError(errorMessage(saveError, t('settings.analysis.errors.saveThresholds')));
    }
  };

  const handleReset = async () => {
    setNotice(null);
    setError(null);
    setFieldErrors({});
    try {
      await resetSettings();
      setThresholdValues(valuesFromSettings(DEFAULT_SETTINGS));
      setNotice('settings.analysis.notices.defaultsRestored');
    } catch (resetError) {
      setError(errorMessage(resetError, t('settings.analysis.errors.restoreDefaults')));
    }
  };

  if (!loaded || profile === undefined) {
    return (
      <div className={styles.page}>
        <PageHeader
          overline={t('settings.page.overline')}
          title={t('settings.page.title')}
          description={t('settings.page.description')}
        />
        <div className={styles.loading} role="status">
          <Skeleton width="40%" height={22} />
          <Skeleton width="100%" height={140} />
          <Skeleton width="100%" height={96} />
          <span className="sr-only">{t('settings.page.loading')}</span>
        </div>
      </div>
    );
  }

  const currentLocaleLabel = locales.find((option) => option.code === locale)?.label ?? locale;

  return (
    <div className={styles.page}>
      <PageHeader
        overline={t('settings.page.overline')}
        title={t('settings.page.title')}
        description={t('settings.page.description')}
      />

      <nav className={styles.sectionNav} aria-label={t('settings.sectionNav.label')}>
        {SECTION_LINKS.map((link) => (
          <a key={link.id} href={`#${link.id}`} className={styles.sectionNavLink}>
            {t(link.labelKey)}
          </a>
        ))}
      </nav>

      <section
        id="settings-accounts"
        className={styles.accountSection}
        aria-labelledby="account-heading"
      >
        <div>
          <h2 id="account-heading" className={styles.sectionTitle}>
            {t('settings.accounts.title')}
          </h2>
          <p className={styles.sectionText}>
            {profileHandles(profile).length > 0
              ? t('settings.accounts.linked', { handles: profileHandles(profile).join(', ') })
              : t('settings.accounts.unlinked')}
          </p>
        </div>
        <ImportPanel
          profile={profile}
          analyzeGameId={analyzeTarget?.gameId ?? null}
          onOpenGame={(gameId) => navigate(analyzeLatestHref(gameId))}
          onBrowseLibrary={() => navigate('/games')}
        />
      </section>

      <Card id="settings-analysis" className={styles.section} aria-labelledby="analysis-heading">
        <div>
          <h2 id="analysis-heading" className={styles.sectionTitle}>
            {t('settings.analysis.title')}
          </h2>
          <p className={styles.sectionText}>{t('settings.analysis.description')}</p>
        </div>

        <div>
          <span id="depth-label" className={styles.fieldLabel}>
            {t('settings.analysis.depthLabel')}
          </span>
          <div className={styles.pillRow} role="group" aria-labelledby="depth-label">
            {ANALYSIS_DEPTH_OPTIONS.map((depth) => (
              <Pill
                key={depth}
                active={settings.analysisDepth === depth}
                disabled={savingDepth}
                onClick={() => void handleDepthChange(depth)}
              >
                {t('settings.analysis.depth.option', { name: depthName(depth), depth })}
              </Pill>
            ))}
          </div>
          <p className={styles.hint}>{depthHint(settings.analysisDepth)}</p>
        </div>

        <form className={styles.form} onSubmit={handleThresholdsSubmit} noValidate>
          <fieldset className={styles.thresholdFieldset}>
            <legend className={styles.fieldLabel}>{t('settings.analysis.thresholdsLegend')}</legend>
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
            <p className={styles.hint}>{t('settings.analysis.thresholdsHint')}</p>
          </fieldset>
          <div className={styles.actions}>
            <Button type="submit" variant="primary">
              {t('settings.analysis.saveThresholds')}
            </Button>
            <Button variant="ghost" onClick={() => void handleReset()}>
              {t('settings.analysis.restoreDefaults')}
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
            {t(notice)}
          </p>
        )}
      </Card>

      <Card
        id="settings-appearance"
        className={styles.section}
        aria-labelledby="appearance-heading"
      >
        <div>
          <h2 id="appearance-heading" className={styles.sectionTitle}>
            {t('settings.appearance.title')}
          </h2>
          <p className={styles.sectionText}>{t('settings.appearance.description')}</p>
        </div>
        <div
          className={styles.pillRow}
          role="group"
          aria-label={t('settings.appearance.groupLabel')}
        >
          {THEME_OPTIONS.map((option) => (
            <Pill
              key={option.value}
              active={preference === option.value}
              onClick={() => setPreference(option.value)}
            >
              {t(option.labelKey)}
            </Pill>
          ))}
        </div>
        <p className={styles.hint}>
          {theme === 'dark'
            ? t('settings.appearance.currentDark')
            : t('settings.appearance.currentLight')}
        </p>
      </Card>

      <Card id="settings-language" className={styles.section} aria-labelledby="language-heading">
        <div>
          <h2 id="language-heading" className={styles.sectionTitle}>
            {t('common.language.label')}
          </h2>
          <p className={styles.sectionText}>{t('common.language.description')}</p>
        </div>
        <div className={styles.pillRow} role="group" aria-labelledby="language-heading">
          {locales.map((option) => (
            <Pill
              key={option.code}
              active={locale === option.code}
              onClick={() => setLocale(option.code)}
            >
              {option.label}
            </Pill>
          ))}
        </div>
        <p className={styles.hint}>
          {t('settings.language.current', { language: currentLocaleLabel })}
        </p>
      </Card>

      <BackupSection />
      <StorageSection />
      <ClearDataSection />

      <Card id="settings-about" className={styles.section} aria-labelledby="about-heading">
        <div>
          <h2 id="about-heading" className={styles.sectionTitle}>
            {t('settings.about.title')}
          </h2>
          <p className={styles.sectionText}>{t('settings.about.description')}</p>
        </div>
        <dl className={styles.aboutMeta}>
          <div className={styles.aboutRow}>
            <dt className={styles.fieldLabel}>{t('settings.about.versionLabel')}</dt>
            <dd className={styles.aboutValue}>
              {t('settings.about.version', { version: APP_VERSION })}
            </dd>
          </div>
        </dl>
      </Card>
    </div>
  );
}
