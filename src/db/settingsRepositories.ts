import { db as defaultDb, type ChessShinpoDB, type SettingsEntity } from './database';
import { DEFAULT_SETTINGS, validateSettings, type AppSettings } from '../features/settings/model';

function copySettings(settings: AppSettings): AppSettings {
  return {
    analysisDepth: settings.analysisDepth,
    thresholds: {
      excellent: settings.thresholds.excellent,
      inaccuracy: settings.thresholds.inaccuracy,
      mistake: settings.thresholds.mistake,
      miss: settings.thresholds.miss,
      blunder: settings.thresholds.blunder,
    },
  };
}

export async function getSettings(db: ChessShinpoDB = defaultDb): Promise<AppSettings> {
  const row = await db.settings.get('local');
  if (!row) return copySettings(DEFAULT_SETTINGS);
  const candidate: AppSettings = {
    analysisDepth: row.analysisDepth,
    thresholds: row.thresholds,
  };
  if (validateSettings(candidate)) return copySettings(DEFAULT_SETTINGS);
  return copySettings(candidate);
}

export async function saveSettings(
  input: AppSettings,
  db: ChessShinpoDB = defaultDb,
  now: number = Date.now(),
): Promise<SettingsEntity> {
  const error = validateSettings(input);
  if (error) throw new Error(error);
  const row: SettingsEntity = {
    id: 'local',
    analysisDepth: input.analysisDepth,
    thresholds: {
      excellent: input.thresholds.excellent,
      inaccuracy: input.thresholds.inaccuracy,
      mistake: input.thresholds.mistake,
      miss: input.thresholds.miss,
      blunder: input.thresholds.blunder,
    },
    updatedAt: now,
  };
  await db.settings.put(row);
  return { ...row, thresholds: { ...row.thresholds } };
}

export async function resetSettings(
  db: ChessShinpoDB = defaultDb,
  now: number = Date.now(),
): Promise<SettingsEntity> {
  return saveSettings(DEFAULT_SETTINGS, db, now);
}
