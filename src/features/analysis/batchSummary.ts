import { t } from '../../i18n';
import type { BatchAnalysisResult } from './batchAnalysis';

/** Human-readable one-line summary for a finished or interrupted batch. */
export function formatBatchSummary(result: BatchAnalysisResult): string {
  const lead = t('games.batchSummary.lead', {
    analyzed: result.analyzed,
    total: result.total,
    count: result.total,
  });
  const details: string[] = [];
  if (result.skipped > 0) {
    details.push(t('games.batchSummary.skipped', { count: result.skipped }));
  }
  if (result.failed > 0) {
    details.push(t('games.batchSummary.failed', { count: result.failed }));
  }
  if (result.cancelled > 0) {
    details.push(t('games.batchSummary.cancelled', { count: result.cancelled }));
  }
  if (result.notStarted > 0) {
    details.push(t('games.batchSummary.notStarted', { count: result.notStarted }));
  }
  return details.length > 0 ? `${lead}, ${details.join(', ')}.` : `${lead}.`;
}
