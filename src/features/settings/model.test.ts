import { describe, expect, it } from 'vitest';
import { ANALYSIS_DEPTH_DEEP, ANALYSIS_DEPTH_QUICK } from '../analysis/types';
import {
  DEFAULT_SETTINGS,
  MAX_ANALYSIS_DEPTH,
  MIN_ANALYSIS_DEPTH,
  THRESHOLD_ORDER_MESSAGE,
  parseThresholdForm,
  validateSettings,
  validateThresholds,
} from './model';

const THRESHOLDS = { excellent: 2, inaccuracy: 10, mistake: 20, miss: 25, blunder: 30 };

describe('settings model', () => {
  it('exposes defaults matching the analysis quick preset', () => {
    expect(DEFAULT_SETTINGS).toEqual({
      analysisDepth: ANALYSIS_DEPTH_QUICK,
      thresholds: THRESHOLDS,
    });
    expect(ANALYSIS_DEPTH_QUICK).toBe(12);
    expect(ANALYSIS_DEPTH_DEEP).toBe(18);
    expect(MIN_ANALYSIS_DEPTH).toBe(1);
  });

  it('accepts valid settings', () => {
    expect(validateSettings(DEFAULT_SETTINGS)).toBeNull();
    expect(
      validateSettings({
        analysisDepth: 18,
        thresholds: { excellent: 2, inaccuracy: 5, mistake: 15, miss: 28, blunder: 40 },
      }),
    ).toBeNull();
    expect(
      validateSettings({
        analysisDepth: MAX_ANALYSIS_DEPTH,
        thresholds: { ...DEFAULT_SETTINGS.thresholds },
      }),
    ).toBeNull();
  });

  it('rejects invalid analysis depth values', () => {
    const badDepths = [0, -1, 31, 12.5, Number.NaN, Number.POSITIVE_INFINITY];
    for (const analysisDepth of badDepths) {
      expect(validateSettings({ ...DEFAULT_SETTINGS, analysisDepth })).toBe(
        'Analysis depth must be a whole number between 1 and 30.',
      );
    }
    expect(
      validateSettings({ ...DEFAULT_SETTINGS, analysisDepth: '12' as unknown as number }),
    ).toBe('Analysis depth must be a whole number between 1 and 30.');
  });

  it('validates thresholds ordering and bounds', () => {
    expect(validateThresholds(THRESHOLDS)).toBeNull();
    expect(validateThresholds({ ...THRESHOLDS, inaccuracy: 0 })).toBe(
      'Inaccuracy must be a whole number between 1 and 100.',
    );
    expect(validateThresholds({ ...THRESHOLDS, blunder: 101 })).toBe(
      'Blunder must be a whole number between 1 and 100.',
    );
    expect(validateThresholds({ ...THRESHOLDS, mistake: 10 })).toBe(THRESHOLD_ORDER_MESSAGE);
    expect(validateThresholds({ ...THRESHOLDS, inaccuracy: 30, mistake: 20 })).toBe(
      THRESHOLD_ORDER_MESSAGE,
    );
    expect(validateThresholds({ ...THRESHOLDS, miss: 15 })).toBe(THRESHOLD_ORDER_MESSAGE);
    expect(validateThresholds({ ...THRESHOLDS, miss: 40 })).toBe(THRESHOLD_ORDER_MESSAGE);
    expect(validateThresholds({ ...THRESHOLDS, excellent: 11 })).toBe(THRESHOLD_ORDER_MESSAGE);
    expect(validateThresholds({ ...THRESHOLDS, inaccuracy: Number.NaN })).toBe(
      'Inaccuracy must be a whole number between 1 and 100.',
    );
  });

  it('parses threshold form values and reports field errors', () => {
    expect(
      parseThresholdForm({
        excellent: ' 2 ',
        inaccuracy: ' 8 ',
        mistake: '18',
        miss: '22',
        blunder: '28',
      }),
    ).toEqual({
      thresholds: { excellent: 2, inaccuracy: 8, mistake: 18, miss: 22, blunder: 28 },
      errors: {},
    });

    const empty = parseThresholdForm({
      excellent: '2',
      inaccuracy: '',
      mistake: '20',
      miss: '25',
      blunder: '30',
    });
    expect(empty.thresholds).toBeNull();
    expect(empty.errors.inaccuracy).toBe('Enter a whole number between 1 and 100.');

    const outOfRange = parseThresholdForm({
      excellent: '2',
      inaccuracy: '0',
      mistake: '20',
      miss: '25',
      blunder: '101',
    });
    expect(outOfRange.thresholds).toBeNull();
    expect(outOfRange.errors.inaccuracy).toBe('Enter a whole number between 1 and 100.');
    expect(outOfRange.errors.blunder).toBe('Enter a whole number between 1 and 100.');

    const decimal = parseThresholdForm({
      excellent: '2',
      inaccuracy: '10.5',
      mistake: '20',
      miss: '25',
      blunder: '30',
    });
    expect(decimal.thresholds).toBeNull();
    expect(decimal.errors.inaccuracy).toBe('Enter a whole number between 1 and 100.');

    const unordered = parseThresholdForm({
      excellent: '2',
      inaccuracy: '30',
      mistake: '20',
      miss: '25',
      blunder: '30',
    });
    expect(unordered.thresholds).toBeNull();
    expect(unordered.errors.general).toBe(THRESHOLD_ORDER_MESSAGE);
  });
});
