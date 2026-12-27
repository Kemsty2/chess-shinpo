import type { TranslationKey } from '../../i18n';
import { CoachError, type CoachErrorCode } from './types';

export const COACH_ERROR_KEYS: Record<CoachErrorCode, TranslationKey> = {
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

/** Maps a generation failure to the localized error key. */
export function coachErrorKey(error: unknown): TranslationKey {
  return error instanceof CoachError ? COACH_ERROR_KEYS[error.code] : 'coach.errors.request_failed';
}
