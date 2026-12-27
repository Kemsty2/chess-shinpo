import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ChessShinpoDB } from './database';
import { getSettings, resetSettings, saveSettings } from './settingsRepositories';
import { DEFAULT_SETTINGS } from '../features/settings/model';

let db: ChessShinpoDB;

beforeEach(() => {
  db = new ChessShinpoDB(`chess-shinpo-settings-${Math.random().toString(36).slice(2)}`);
});

afterEach(async () => {
  await db.delete();
});

describe('settings repository', () => {
  it('returns defaults when no settings are stored', async () => {
    const settings = await getSettings(db);
    expect(settings).toEqual(DEFAULT_SETTINGS);
    expect(settings.thresholds).not.toBe(DEFAULT_SETTINGS.thresholds);
  });

  it('saves and reloads settings with a timestamp', async () => {
    const input = {
      analysisDepth: 18,
      thresholds: { excellent: 2, inaccuracy: 6, mistake: 16, miss: 24, blunder: 32 },
    };
    const saved = await saveSettings(input, db, 123_456);
    expect(saved).toEqual({
      id: 'local',
      analysisDepth: 18,
      thresholds: { excellent: 2, inaccuracy: 6, mistake: 16, miss: 24, blunder: 32 },
      updatedAt: 123_456,
    });
    expect(await getSettings(db)).toEqual({
      analysisDepth: 18,
      thresholds: { excellent: 2, inaccuracy: 6, mistake: 16, miss: 24, blunder: 32 },
    });
  });

  it('rejects invalid settings before writing', async () => {
    await expect(saveSettings({ ...DEFAULT_SETTINGS, analysisDepth: 0 }, db)).rejects.toThrow(
      'Analysis depth must be a whole number between 1 and 30.',
    );
    await expect(
      saveSettings(
        {
          analysisDepth: 12,
          thresholds: { excellent: 2, inaccuracy: 20, mistake: 10, miss: 20, blunder: 30 },
        },
        db,
      ),
    ).rejects.toThrow(
      'Thresholds must increase: Excellent must be at most Inaccuracy, Mistake and Blunder must increase above it, with Miss between Mistake and Blunder.',
    );
    expect(await db.settings.count()).toBe(0);
  });

  it('falls back to defaults if the stored row is corrupt', async () => {
    await db.settings.put({
      id: 'local',
      analysisDepth: 999,
      thresholds: { excellent: 2, inaccuracy: 10, mistake: 20, miss: 25, blunder: 30 },
      updatedAt: 1,
    });
    expect(await getSettings(db)).toEqual(DEFAULT_SETTINGS);
  });

  it('resets settings back to defaults', async () => {
    await saveSettings(
      {
        analysisDepth: 18,
        thresholds: { excellent: 2, inaccuracy: 5, mistake: 15, miss: 28, blunder: 40 },
      },
      db,
      1000,
    );
    const reset = await resetSettings(db, 2000);
    expect(reset.updatedAt).toBe(2000);
    expect(await getSettings(db)).toEqual(DEFAULT_SETTINGS);
  });
});
