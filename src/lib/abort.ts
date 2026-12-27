import { t } from '../i18n';

export function createAbortError(message?: string): DOMException {
  return new DOMException(message ?? t('common.engineErrors.aborted'), 'AbortError');
}

export function isAbortError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    (error as { name?: unknown }).name === 'AbortError'
  );
}

export function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw createAbortError();
  }
}
