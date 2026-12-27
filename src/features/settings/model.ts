import { subscribeLocale, t } from '../../i18n';
import {
  ANALYSIS_DEPTH_DEEP,
  ANALYSIS_DEPTH_QUICK,
  CLASSIFICATION_THRESHOLD_FIELDS,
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

export type ThresholdFormValues = Record<ThresholdField, string>;

export type ThresholdFormErrors = Partial<Record<ThresholdField, string>> & {
  general?: string;
};

export interface ParsedThresholdForm {
  thresholds: ClassificationThresholds | null;
  errors: ThresholdFormErrors;
}

export const THRESHOLD_FIELDS: readonly ThresholdField[] = CLASSIFICATION_THRESHOLD_FIELDS;

export const THRESHOLD_LABELS: Record<ThresholdField, string> = {
  get excellent() {
    return t('settings.thresholds.excellent');
  },
  get inaccuracy() {
    return t('settings.thresholds.inaccuracy');
  },
  get mistake() {
    return t('settings.thresholds.mistake');
  },
  get miss() {
    return t('settings.thresholds.miss');
  },
  get blunder() {
    return t('settings.thresholds.blunder');
  },
};

export let THRESHOLD_ORDER_MESSAGE = t('settings.validation.thresholdOrder');
subscribeLocale(() => {
  THRESHOLD_ORDER_MESSAGE = t('settings.validation.thresholdOrder');
});

function isWholeNumberInRange(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
}

export function validateAnalysisDepth(value: unknown): string | null {
  return isWholeNumberInRange(value, MIN_ANALYSIS_DEPTH, MAX_ANALYSIS_DEPTH)
    ? null
    : t('settings.validation.analysisDepth', { min: MIN_ANALYSIS_DEPTH, max: MAX_ANALYSIS_DEPTH });
}

export function validateThresholds(thresholds: unknown): string | null {
  if (typeof thresholds !== 'object' || thresholds === null) {
    return t('settings.validation.thresholdsBounds', {
      min: MIN_THRESHOLD,
      max: MAX_THRESHOLD,
    });
  }
  const values = thresholds as Partial<Record<ThresholdField, unknown>>;
  for (const field of THRESHOLD_FIELDS) {
    if (!isWholeNumberInRange(values[field], MIN_THRESHOLD, MAX_THRESHOLD)) {
      return t('settings.validation.thresholdEntry', {
        label: THRESHOLD_LABELS[field],
        min: MIN_THRESHOLD,
        max: MAX_THRESHOLD,
      });
    }
  }
  const ordered = values as ClassificationThresholds;
  if (!(
    ordered.excellent <= ordered.inaccuracy &&
    ordered.inaccuracy < ordered.mistake &&
    ordered.mistake < ordered.blunder &&
    ordered.miss >= ordered.mistake &&
    ordered.miss <= ordered.blunder
  )) {
    return t('settings.validation.thresholdOrder');
  }
  return null;
}

export function validateSettings(settings: unknown): string | null {
  if (typeof settings !== 'object' || settings === null) {
    return t('settings.validation.invalidSettings');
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
      errors[field] = t('settings.validation.enterWholeNumber');
    } else {
      parsed[field] = number;
    }
  }

  if (THRESHOLD_FIELDS.some((field) => errors[field])) {
    return { thresholds: null, errors };
  }

  const thresholds: ClassificationThresholds = {
    excellent: parsed.excellent ?? 0,
    inaccuracy: parsed.inaccuracy ?? 0,
    mistake: parsed.mistake ?? 0,
    miss: parsed.miss ?? 0,
    blunder: parsed.blunder ?? 0,
  };
  const orderingError = validateThresholds(thresholds);
  if (orderingError) {
    return { thresholds: null, errors: { ...errors, general: orderingError } };
  }
  return { thresholds, errors };
}
