import { describe, expect, it } from 'vitest';
import { ANALYSIS_DEPTH_DEEP, ANALYSIS_DEPTH_QUICK } from '../analysis/types';
import {
  DEFAULT_SETTINGS,
  MAX_ANALYSIS_DEPTH,
  MIN_ANALYSIS_DEPTH,
  parseThresholdForm,
  validateSettings,
  validateThresholds,
} from './model';

describe('settings model', () => {
  it('exposes defaults matching the analysis quick preset', () => {
    expect(DEFAULT_SETTINGS).toEqual({
      analysisDepth: ANALYSIS_DEPTH_QUICK,
      thresholds: { inaccuracy: 10, mistake: 20, blunder: 30 },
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
        thresholds: { inaccuracy: 5, mistake: 15, blunder: 40 },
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
    expect(validateThresholds({ inaccuracy: 10, mistake: 20, blunder: 30 })).toBeNull();
    expect(validateThresholds({ inaccuracy: 0, mistake: 20, blunder: 30 })).toBe(
      'Inaccuracy must be a whole number between 1 and 100.',
    );
    expect(validateThresholds({ inaccuracy: 10, mistake: 20, blunder: 101 })).toBe(
      'Blunder must be a whole number between 1 and 100.',
    );
    expect(validateThresholds({ inaccuracy: 10, mistake: 10, blunder: 30 })).toBe(
      'Thresholds must increase: inaccuracy < mistake < blunder.',
    );
    expect(validateThresholds({ inaccuracy: 30, mistake: 20, blunder: 10 })).toBe(
      'Thresholds must increase: inaccuracy < mistake < blunder.',
    );
    expect(
      validateThresholds({ inaccuracy: Number.NaN, mistake: 20, blunder: 30 }),
    ).toBe('Inaccuracy must be a whole number between 1 and 100.');
  });

  it('parses threshold form values and reports field errors', () => {
    expect(
      parseThresholdForm({ inaccuracy: ' 8 ', mistake: '18', blunder: '28' }),
    ).toEqual({
      thresholds: { inaccuracy: 8, mistake: 18, blunder: 28 },
      errors: {},
    });

    const empty = parseThresholdForm({ inaccuracy: '', mistake: '20', blunder: '30' });
    expect(empty.thresholds).toBeNull();
    expect(empty.errors.inaccuracy).toBe('Enter a whole number between 1 and 100.');

    const outOfRange = parseThresholdForm({ inaccuracy: '0', mistake: '20', blunder: '101' });
    expect(outOfRange.thresholds).toBeNull();
    expect(outOfRange.errors.inaccuracy).toBe('Enter a whole number between 1 and 100.');
    expect(outOfRange.errors.blunder).toBe('Enter a whole number between 1 and 100.');

    const decimal = parseThresholdForm({ inaccuracy: '10.5', mistake: '20', blunder: '30' });
    expect(decimal.thresholds).toBeNull();
    expect(decimal.errors.inaccuracy).toBe('Enter a whole number between 1 and 100.');

    const unordered = parseThresholdForm({ inaccuracy: '30', mistake: '20', blunder: '30' });
    expect(unordered.thresholds).toBeNull();
    expect(unordered.errors.general).toBe(
      'Thresholds must increase: inaccuracy < mistake < blunder.',
    );
  });
});
