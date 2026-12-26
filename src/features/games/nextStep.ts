import type { AnalysisEntity, GameEntity } from '../../db/database';

export type NextStepStatus = 'connect' | 'sync' | 'analyze' | 'review';

export interface NextStep {
  status: NextStepStatus;
  gameId: string | null;
  href: string;
  actionLabel: string;
}

export function analyzeLatestHref(gameId: string): string {
  return `/games/${encodeURIComponent(gameId)}?analyze=quick`;
}

export interface NextStepInput {
  hasProfile: boolean;
  games: ReadonlyArray<Pick<GameEntity, 'id' | 'endTime' | 'importedAt'>>;
  analyses: ReadonlyArray<Pick<AnalysisEntity, 'gameId' | 'status'>>;
}

/**
 * Picks the most useful next action for a user who has no practice data yet:
 * import → analyze the newest unanalyzed game → open the latest game.
 */
export function pickNextStep({ hasProfile, games, analyses }: NextStepInput): NextStep {
  if (games.length === 0) {
    return hasProfile
      ? { status: 'sync', gameId: null, href: '/games', actionLabel: 'Import games' }
      : { status: 'connect', gameId: null, href: '/', actionLabel: 'Import games' };
  }

  const sorted = [...games].sort(
    (a, b) => b.endTime - a.endTime || b.importedAt - a.importedAt || a.id.localeCompare(b.id),
  );
  const doneIds = new Set(
    analyses.filter((analysis) => analysis.status === 'done').map((analysis) => analysis.gameId),
  );
  const unanalyzed = sorted.find((game) => !doneIds.has(game.id));
  if (unanalyzed) {
    return {
      status: 'analyze',
      gameId: unanalyzed.id,
      href: analyzeLatestHref(unanalyzed.id),
      actionLabel: 'Analyze latest game',
    };
  }

  const latest = sorted[0]!;
  return {
    status: 'review',
    gameId: latest.id,
    href: `/games/${encodeURIComponent(latest.id)}`,
    actionLabel: 'Open latest game',
  };
}
