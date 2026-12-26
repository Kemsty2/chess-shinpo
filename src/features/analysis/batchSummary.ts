import type { BatchAnalysisResult } from './batchAnalysis';

/** Human-readable one-line summary for a finished or interrupted batch. */
export function formatBatchSummary(result: BatchAnalysisResult): string {
  const lead = `Analyzed ${result.analyzed} of ${result.total} ${result.total === 1 ? 'game' : 'games'}`;
  const details: string[] = [];
  if (result.skipped > 0) details.push(`skipped ${result.skipped} already analyzed`);
  if (result.failed > 0) details.push(`${result.failed} failed`);
  if (result.cancelled > 0) details.push(`${result.cancelled} cancelled`);
  if (result.notStarted > 0) details.push(`${result.notStarted} not started`);
  return details.length > 0 ? `${lead}, ${details.join(', ')}.` : `${lead}.`;
}
