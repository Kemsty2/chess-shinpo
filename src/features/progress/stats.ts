import type {
  AnalysisEntity,
  GameEntity,
  GameOutcome,
  MoveEvalEntity,
  PuzzleEntity,
  PuzzleReviewEvent,
} from '../../db/database';
import { t } from '../../i18n';
import { DAY_MS } from '../puzzles/srs';
import { THEME_LABELS } from '../puzzles/types';
import { userMoveColor } from '../puzzles/generate';

export type GamePhase = 'opening' | 'middlegame' | 'endgame';

export interface AccuracyTrendPoint {
  gameId: string;
  completedAt: number;
  accuracy: number;
  opponent: string | null;
  outcome: GameOutcome | null;
}

export interface PhaseBlunderStats {
  phase: GamePhase;
  moves: number;
  blunders: number;
  rate: number | null;
}

export interface ProgressStats {
  averageAccuracy: number | null;
  blunderRate: number | null;
  puzzlesSolved: number;
  puzzleAttempts: number;
  solveRate: number | null;
  streakDays: number;
}

export interface ActivityItem {
  id: string;
  kind: 'analysis' | 'review';
  at: number;
  title: string;
  detail: string;
  href: string;
}

export interface ProgressStatsInput {
  analyses: AnalysisEntity[];
  games: GameEntity[];
  puzzles: PuzzleEntity[];
  events: PuzzleReviewEvent[];
  moves: MoveEvalEntity[];
  now: number;
}

const PHASE_ORDER: GamePhase[] = ['opening', 'middlegame', 'endgame'];

export function phaseForMoveNumber(moveNumber: number): GamePhase {
  if (moveNumber <= 10) return 'opening';
  if (moveNumber <= 30) return 'middlegame';
  return 'endgame';
}

/** A finished analysis timestamp used for ordering and activity. */
function analysisTime(analysis: AnalysisEntity): number {
  return analysis.completedAt ?? analysis.updatedAt;
}

export function buildAccuracyTrend(
  analyses: AnalysisEntity[],
  games: GameEntity[],
): AccuracyTrendPoint[] {
  const gamesById = new Map(games.map((game) => [game.id, game]));
  return analyses
    .filter((analysis) => analysis.status === 'done' && analysis.accuracy !== null)
    .map((analysis) => {
      const game = gamesById.get(analysis.gameId);
      const accuracy = analysis.accuracy;
      if (accuracy === null) {
        throw new Error('Filtered analysis is missing accuracy.');
      }
      return {
        gameId: analysis.gameId,
        completedAt: analysisTime(analysis),
        accuracy,
        opponent: game
          ? game.userColor === 'white'
            ? game.black.username
            : game.white.username
          : null,
        outcome: game?.userOutcome ?? null,
      };
    })
    .sort((a, b) => a.completedAt - b.completedAt || a.gameId.localeCompare(b.gameId));
}

export function computeBlunderRateByPhase(moves: MoveEvalEntity[]): PhaseBlunderStats[] {
  const buckets: Record<GamePhase, { moves: number; blunders: number }> = {
    opening: { moves: 0, blunders: 0 },
    middlegame: { moves: 0, blunders: 0 },
    endgame: { moves: 0, blunders: 0 },
  };
  for (const move of moves) {
    const bucket = buckets[phaseForMoveNumber(move.moveNumber)];
    bucket.moves += 1;
    if (move.classification === 'blunder') bucket.blunders += 1;
  }
  return PHASE_ORDER.map((phase) => {
    const { moves: count, blunders } = buckets[phase];
    return {
      phase,
      moves: count,
      blunders,
      rate: count > 0 ? (blunders / count) * 100 : null,
    };
  });
}

/** Consecutive active days ending today or yesterday (UTC day buckets). */
export function computeStreak(activity: number[], now: number): number {
  if (activity.length === 0) return 0;
  const days = new Set(activity.map((timestamp) => Math.floor(timestamp / DAY_MS)));
  const today = Math.floor(now / DAY_MS);
  const latest = Math.max(...days);
  if (latest < today - 1) return 0;
  let streak = 0;
  let cursor = latest;
  while (days.has(cursor)) {
    streak += 1;
    cursor -= 1;
  }
  return streak;
}

/** Keeps only moves played by the library user (games without metadata are skipped). */
export function getUserMoves(moves: MoveEvalEntity[], games: GameEntity[]): MoveEvalEntity[] {
  const gamesById = new Map(games.map((game) => [game.id, game]));
  return moves.filter((move) => {
    const game = gamesById.get(move.gameId);
    return game !== undefined && move.color === userMoveColor(game);
  });
}

export function computeProgressStats(input: ProgressStatsInput): ProgressStats {
  const { analyses, games, events, moves, now } = input;
  const trend = buildAccuracyTrend(analyses, games);
  const recent = trend.slice(-10);
  const averageAccuracy =
    recent.length > 0
      ? recent.reduce((sum, point) => sum + point.accuracy, 0) / recent.length
      : null;

  const ownedMoves = getUserMoves(moves, games);
  const userMoves = ownedMoves.length;
  const userBlunders = ownedMoves.filter((move) => move.classification === 'blunder').length;

  const puzzlesSolved = events.filter((event) => event.result === 'solved').length;
  const puzzleAttempts = events.length;
  const completedAnalyses = analyses
    .filter((analysis) => analysis.status === 'done' && analysis.completedAt !== null)
    .map((analysis) => analysis.completedAt as number);
  const streakDays = computeStreak(
    [...events.map((event) => event.reviewedAt), ...completedAnalyses],
    now,
  );

  return {
    averageAccuracy,
    blunderRate: userMoves > 0 ? (userBlunders / userMoves) * 100 : null,
    puzzlesSolved,
    puzzleAttempts,
    solveRate: puzzleAttempts > 0 ? (puzzlesSolved / puzzleAttempts) * 100 : null,
    streakDays,
  };
}

export function buildRecentActivity(
  analyses: AnalysisEntity[],
  games: GameEntity[],
  events: PuzzleReviewEvent[],
  limit = 6,
): ActivityItem[] {
  const gamesById = new Map(games.map((game) => [game.id, game]));
  const analysisItems: ActivityItem[] = analyses
    .filter((analysis) => analysis.status === 'done')
    .map((analysis) => {
      const game = gamesById.get(analysis.gameId);
      const accuracy = analysis.accuracy === null ? '—' : `${analysis.accuracy.toFixed(1)}%`;
      return {
        id: `analysis-${analysis.gameId}`,
        kind: 'analysis' as const,
        at: analysisTime(analysis),
        title: game
          ? t('progress.activity.analyzedWithPlayers', {
              white: game.white.username,
              black: game.black.username,
            })
          : t('progress.activity.analyzedGame'),
        detail: t('progress.activity.accuracyDetail', { accuracy }),
        href: `/games/${encodeURIComponent(analysis.gameId)}`,
      };
    });

  const reviewItems: ActivityItem[] = events.map((event, index) => ({
    id: `review-${event.id ?? `${event.puzzleId}-${event.reviewedAt}-${index}`}`,
    kind: 'review' as const,
    at: event.reviewedAt,
    title:
      event.result === 'solved'
        ? t('progress.activity.solvedPuzzle')
        : t('progress.activity.missedPuzzle'),
    detail: THEME_LABELS[event.theme],
    href: '/puzzles',
  }));

  return [...analysisItems, ...reviewItems]
    .sort((a, b) => b.at - a.at || a.id.localeCompare(b.id))
    .slice(0, limit);
}
