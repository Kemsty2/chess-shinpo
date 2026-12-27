import { describe, expect, it } from 'vitest';
import { MAX_BATCH_CONCURRENCY, pickBatchConcurrency } from './batchConcurrency';

describe('pickBatchConcurrency', () => {
  it('uses one worker on low-core devices and caps parallel workers', () => {
    expect(pickBatchConcurrency(1)).toBe(1);
    expect(pickBatchConcurrency(2)).toBe(1);
    expect(pickBatchConcurrency(3)).toBe(1);
    expect(pickBatchConcurrency(4)).toBe(2);
    expect(pickBatchConcurrency(6)).toBe(3);
    expect(pickBatchConcurrency(16)).toBe(MAX_BATCH_CONCURRENCY);
    expect(pickBatchConcurrency(Number.NaN)).toBe(1);
  });
});
