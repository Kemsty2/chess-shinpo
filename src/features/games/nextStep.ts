import type { AnalysisEntity, GameEntity } from '../../db/database';
import { t } from '../../i18n';

export type NextStepStatus = 'connect' | 'sync' | 'analyze' | 'review';

export type NextStep =
  | { status: 'connect'; gameId: null; href: string; actionLabel: string }
  | { status: 'sync'; gameId: null; href: string; actionLabel: string }
  | { status: 'analyze'; gameId: string; href: string; actionLabel: string }
  | { status: 'review'; gameId: string; href: string; actionLabel: string };

/**
 * Deep-link contract: `?analyze=quick` asks GameDetailPage/GameViewer to start
 * or resume an analysis unless a complete analysis for every move already
 * exists. The query parameter overrides the saved default depth with quick.
 */
export function analyzeLatestHref(gameId: string): string {
  return `/games/${encodeURIComponent(gameId)}?analyze=quick`;
}

/** Opens the game review when analyzed, otherwise deep-links quick analysis. */
export function gameEntryHref(gameId: string, analyzed: boolean): string {
  return analyzed ? `/games/${encodeURIComponent(gameId)}` : analyzeLatestHref(gameId);
}

export interface NextStepInput {
  hasProfile: boolean;
  games: ReadonlyArray<Pick<GameEntity, 'id' | 'endTime' | 'importedAt'>>;
  analyses: ReadonlyArray<Pick<AnalysisEntity, 'gameId' | 'status'>>;
}

export interface AnalyzeTarget {
  gameId: string;
  href: string;
  actionLabel: string;
}

function newestFirst<T extends Pick<GameEntity, 'id' | 'endTime' | 'importedAt'>>(
  games: ReadonlyArray<T>,
): T[] {
  return [...games].sort(
    (a, b) => b.endTime - a.endTime || b.importedAt - a.importedAt || a.id.localeCompare(b.id),
  );
}

/** The newest game that does not have a completed analysis, if any. */
export function pickAnalyzeTarget({
  games,
  analyses,
}: Pick<NextStepInput, 'games' | 'analyses'>): AnalyzeTarget | null {
  const sorted = newestFirst(games);
  const doneIds = new Set(
    analyses.filter((analysis) => analysis.status === 'done').map((analysis) => analysis.gameId),
  );
  const unanalyzed = sorted.find((game) => !doneIds.has(game.id));
  if (!unanalyzed) return null;
  return {
    gameId: unanalyzed.id,
    href: analyzeLatestHref(unanalyzed.id),
    actionLabel: t('games.nextStep.analyze'),
  };
}

/**
 * Picks the next action from library/analysis state: import → analyze the
 * newest unanalyzed game → open the latest game. Safe to reuse when practice
 * data already exists because it only considers games and analyses.
 */
export function pickNextStep({ hasProfile, games, analyses }: NextStepInput): NextStep {
  if (games.length === 0) {
    return hasProfile
      ? {
          status: 'sync',
          gameId: null,
          href: '/games',
          actionLabel: t('games.nextStep.importGames'),
        }
      : {
          status: 'connect',
          gameId: null,
          href: '/',
          actionLabel: t('games.nextStep.importGames'),
        };
  }

  const target = pickAnalyzeTarget({ games, analyses });
  if (target) {
    return { status: 'analyze', ...target };
  }

  const latest = newestFirst(games)[0]!;
  return {
    status: 'review',
    gameId: latest.id,
    href: gameEntryHref(latest.id, true),
    actionLabel: t('games.nextStep.openLatest'),
  };
}
