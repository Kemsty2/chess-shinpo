import { describe, expect, it } from 'vitest';
import type { BatchAnalysisResult } from './batchAnalysis';
import { formatBatchSummary } from './batchSummary';

function result(overrides: Partial<BatchAnalysisResult> = {}): BatchAnalysisResult {
  return {
    total: 2,
    depth: 12,
    results: [],
    analyzed: 2,
    skipped: 0,
    failed: 0,
    cancelled: 0,
    notStarted: 0,
    interrupted: false,
    ...overrides,
  };
}

describe('formatBatchSummary', () => {
  it('summarizes complete, skipped and failed batches', () => {
    expect(formatBatchSummary(result())).toBe('Analyzed 2 of 2 games.');
    expect(formatBatchSummary(result({ total: 1, analyzed: 1 }))).toBe('Analyzed 1 of 1 game.');
    expect(formatBatchSummary(result({ total: 3, analyzed: 2, skipped: 1 }))).toBe(
      'Analyzed 2 of 3 games, skipped 1 already analyzed.',
    );
    expect(formatBatchSummary(result({ total: 3, analyzed: 2, failed: 1 }))).toBe(
      'Analyzed 2 of 3 games, 1 failed.',
    );
  });

  it('summarizes interrupted batches with remaining games', () => {
    expect(
      formatBatchSummary(
        result({
          total: 3,
          analyzed: 1,
          skipped: 1,
          cancelled: 1,
          failed: 0,
          notStarted: 0,
          interrupted: true,
        }),
      ),
    ).toBe('Analyzed 1 of 3 games, skipped 1 already analyzed, 1 cancelled.');
    expect(
      formatBatchSummary(
        result({ total: 3, analyzed: 0, cancelled: 1, notStarted: 2, interrupted: true }),
      ),
    ).toBe('Analyzed 0 of 3 games, 1 cancelled, 2 not started.');
  });
});
