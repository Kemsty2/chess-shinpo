import {
  ANALYSIS_DEPTH_DEEP,
  ANALYSIS_DEPTH_QUICK,
  DEFAULT_ANALYSIS_DEPTH,
  DEFAULT_CLASSIFICATION_THRESHOLDS,
  type ClassificationThresholds,
} from '../analysis/types';

export interface AppSettings {
  analysisDepth: number;
  thresholds: ClassificationThresholds;
}

export const DEFAULT_SETTINGS: AppSettings = {
  analysisDepth: DEFAULT_ANALYSIS_DEPTH,
  thresholds: { ...DEFAULT_CLASSIFICATION_THRESHOLDS },
};

export const ANALYSIS_DEPTH_OPTIONS = [ANALYSIS_DEPTH_QUICK, ANALYSIS_DEPTH_DEEP] as const;
export const MIN_ANALYSIS_DEPTH = 1;
export const MAX_ANALYSIS_DEPTH = 30;
export const MIN_THRESHOLD = 1;
export const MAX_THRESHOLD = 100;

export type ThresholdField = keyof ClassificationThresholds;

export interface ThresholdFormValues {
  inaccuracy: string;
  mistake: string;
  blunder: string;
}

export interface ThresholdFormErrors {
  inaccuracy?: string;
  mistake?: string;
  blunder?: string;
  general?: string;
}

export interface ParsedThresholdForm {
  thresholds: ClassificationThresholds | null;
  errors: ThresholdFormErrors;
}

const THRESHOLD_FIELDS: ThresholdField[] = ['inaccuracy', 'mistake', 'blunder'];

const THRESHOLD_LABELS: Record<ThresholdField, string> = {
  inaccuracy: 'Inaccuracy',
  mistake: 'Mistake',
  blunder: 'Blunder',
};

function isWholeNumberInRange(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
}

export function validateAnalysisDepth(value: unknown): string | null {
  return isWholeNumberInRange(value, MIN_ANALYSIS_DEPTH, MAX_ANALYSIS_DEPTH)
    ? null
    : `Analysis depth must be a whole number between ${MIN_ANALYSIS_DEPTH} and ${MAX_ANALYSIS_DEPTH}.`;
}

export function validateThresholds(thresholds: unknown): string | null {
  if (typeof thresholds !== 'object' || thresholds === null) {
    return `Thresholds must be whole numbers between ${MIN_THRESHOLD} and ${MAX_THRESHOLD}.`;
  }
  const values = thresholds as Partial<Record<ThresholdField, unknown>>;
  for (const field of THRESHOLD_FIELDS) {
    if (!isWholeNumberInRange(values[field], MIN_THRESHOLD, MAX_THRESHOLD)) {
      return `${THRESHOLD_LABELS[field]} must be a whole number between ${MIN_THRESHOLD} and ${MAX_THRESHOLD}.`;
    }
  }
  const ordered = values as ClassificationThresholds;
  if (!(ordered.inaccuracy < ordered.mistake && ordered.mistake < ordered.blunder)) {
    return 'Thresholds must increase: inaccuracy < mistake < blunder.';
  }
  return null;
}

export function validateSettings(settings: unknown): string | null {
  if (typeof settings !== 'object' || settings === null) {
    return 'Settings are invalid.';
  }
  const value = settings as Partial<AppSettings>;
  const depthError = validateAnalysisDepth(value.analysisDepth);
  if (depthError) return depthError;
  return validateThresholds(value.thresholds);
}

export function parseThresholdForm(values: ThresholdFormValues): ParsedThresholdForm {
  const errors: ThresholdFormErrors = {};
  const parsed: Partial<Record<ThresholdField, number>> = {};

  for (const field of THRESHOLD_FIELDS) {
    const raw = values[field].trim();
    const number = raw === '' ? Number.NaN : Number(raw);
    if (
      raw === '' ||
      !Number.isInteger(number) ||
      number < MIN_THRESHOLD ||
      number > MAX_THRESHOLD
    ) {
      errors[field] = 'Enter a whole number between 1 and 100.';
    } else {
      parsed[field] = number;
    }
  }

  if (errors.inaccuracy || errors.mistake || errors.blunder) {
    return { thresholds: null, errors };
  }

  const thresholds: ClassificationThresholds = {
    inaccuracy: parsed.inaccuracy ?? 0,
    mistake: parsed.mistake ?? 0,
    blunder: parsed.blunder ?? 0,
  };
  const orderingError = validateThresholds(thresholds);
  if (orderingError) {
    return { thresholds: null, errors: { ...errors, general: orderingError } };
  }
  return { thresholds, errors };
}
