export const MAX_BATCH_CONCURRENCY = 3;

/**
 * Picks how many local Stockfish workers a batch should use. Leaves roughly
 * half the reported hardware threads for the UI and caps at three workers so
 * phones and low-core machines stay responsive.
 */
export function pickBatchConcurrency(hardwareConcurrency?: number): number {
  const cores =
    typeof hardwareConcurrency === 'number' && Number.isFinite(hardwareConcurrency)
      ? hardwareConcurrency
      : 2;
  return Math.min(MAX_BATCH_CONCURRENCY, Math.max(1, Math.floor(cores / 2)));
}

/** Reads the browser's hardware concurrency with a safe low-end fallback. */
export function defaultBatchConcurrency(): number {
  if (typeof navigator === 'undefined') return 1;
  return pickBatchConcurrency(navigator.hardwareConcurrency);
}
