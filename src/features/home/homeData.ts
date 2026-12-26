import type {
  AnalysisEntity,
  GameEntity,
  MoveEvalEntity,
  ProfileEntity,
  PuzzleEntity,
  PuzzleReviewEvent,
} from '../../db/database';
import { getMoveEvalsForGames, listAnalyses } from '../../db/analysisRepositories';
import { listPuzzles, listReviewEvents } from '../../db/puzzleRepositories';
import { getProfile, listLibraryGames } from '../../db/repositories';
import type { MoveClassification } from '../analysis/types';
import {
  getDuePuzzles,
  summarizeThemes,
  weakestTheme,
  type ThemeSummary,
} from '../puzzles/summary';
import {
  buildAccuracyTrend,
  computeProgressStats,
  type AccuracyTrendPoint,
} from '../progress/stats';

export interface HomeSnapshot {
  profile: ProfileEntity | null;
  games: GameEntity[];
  analyses: AnalysisEntity[];
  moves: MoveEvalEntity[];
  puzzles: PuzzleEntity[];
  events: PuzzleReviewEvent[];
  now: number;
}

export interface RecentGame {
  game: GameEntity;
  analysis: AnalysisEntity | null;
  accuracy: number | null;
  analyzed: boolean;
}

export interface LastGameInsight {
  game: GameEntity;
  analysis: AnalysisEntity | null;
  accuracy: number | null;
  accuracyDelta: number | null;
  sparkline: AccuracyTrendPoint[];
  mistakeSummary: string | null;
}

export interface HomePracticeStats {
  dueCount: number;
  themes: ThemeSummary[];
  weakest: ThemeSummary | null;
  streakDays: number;
  puzzlesSolved: number;
  puzzleAttempts: number;
  solveRate: number | null;
  averageAccuracy: number | null;
  blunderRate: number | null;
  analyzedGames: number;
  totalGames: number;
}

export interface DailyPuzzle {
  puzzle: PuzzleEntity;
  due: boolean;
}

export async function loadHomeSnapshot(now: number = Date.now()): Promise<HomeSnapshot> {
  const profile = (await getProfile()) ?? null;
  const [games, analyses, puzzles, events] = await Promise.all([
    listLibraryGames(),
    listAnalyses(),
    listPuzzles(),
    listReviewEvents(),
  ]);
  const doneGameIds = analyses
    .filter((analysis) => analysis.status === 'done')
    .map((analysis) => analysis.gameId);
  const moves = await getMoveEvalsForGames(doneGameIds);
  return { profile, games, analyses, moves, puzzles, events, now };
}

export function buildRecentGames(
  games: GameEntity[],
  analyses: AnalysisEntity[],
  limit = 4,
): RecentGame[] {
  const analysisByGame = new Map(analyses.map((analysis) => [analysis.gameId, analysis]));
  return [...games]
    .sort(
      (a, b) => b.endTime - a.endTime || b.importedAt - a.importedAt || a.id.localeCompare(b.id),
    )
    .slice(0, limit)
    .map((game) => {
      const analysis = analysisByGame.get(game.id) ?? null;
      const analyzed = analysis?.status === 'done';
      return {
        game,
        analysis,
        accuracy: analyzed ? analysis.accuracy : null,
        analyzed,
      };
    });
}

export function buildLastGameInsight(
  recent: RecentGame | null,
  analyses: AnalysisEntity[],
  games: GameEntity[],
): LastGameInsight | null {
  if (!recent) return null;
  const trend = buildAccuracyTrend(analyses, games);
  const analysis = recent.analyzed ? recent.analysis : null;
  let accuracyDelta: number | null = null;

  if (analysis && recent.accuracy !== null) {
    const index = trend.findIndex((point) => point.gameId === recent.game.id);
    if (index > 0) {
      const previous = trend[index - 1];
      if (previous) accuracyDelta = recent.accuracy - previous.accuracy;
    }
  }

  return {
    game: recent.game,
    analysis,
    accuracy: recent.accuracy,
    accuracyDelta,
    sparkline: trend.slice(-8),
    mistakeSummary: analysis ? formatMistakeSummary(analysis.counts) : null,
  };
}

export function buildHomePracticeStats(
  input: Pick<HomeSnapshot, 'analyses' | 'games' | 'puzzles' | 'events' | 'now'> & {
    moves?: MoveEvalEntity[];
  },
): HomePracticeStats {
  const { analyses, games, puzzles, events, now } = input;
  const progress = computeProgressStats({
    analyses,
    games,
    puzzles,
    events,
    moves: input.moves ?? [],
    now,
  });
  const summaries = summarizeThemes(puzzles, now);
  const gameIds = new Set(games.map((game) => game.id));
  const analyzedGames = analyses.filter(
    (analysis) => analysis.status === 'done' && gameIds.has(analysis.gameId),
  ).length;

  return {
    dueCount: getDuePuzzles(puzzles, now).length,
    themes: summaries,
    weakest: weakestTheme(summaries),
    streakDays: progress.streakDays,
    puzzlesSolved: progress.puzzlesSolved,
    puzzleAttempts: progress.puzzleAttempts,
    solveRate: progress.solveRate,
    averageAccuracy: progress.averageAccuracy,
    blunderRate: progress.blunderRate,
    analyzedGames,
    totalGames: games.length,
  };
}

/** Picks the most instructive due puzzle, or the highest-drop puzzle as a preview. */
export function pickDailyPuzzle(puzzles: PuzzleEntity[], now: number): DailyPuzzle | null {
  const due = getDuePuzzles(puzzles, now);
  const pool = due.length > 0 ? due : puzzles;
  const [puzzle] = [...pool].sort(
    (a, b) =>
      b.winPercentDrop - a.winPercentDrop ||
      a.dueAt - b.dueAt ||
      a.ply - b.ply ||
      a.id.localeCompare(b.id),
  );
  return puzzle ? { puzzle, due: due.length > 0 } : null;
}

export function formatAccuracy(accuracy: number | null): string {
  return accuracy === null ? '—' : `${accuracy.toFixed(1)}%`;
}

export function formatAccuracyDelta(delta: number): string {
  if (delta === 0) return 'No accuracy change vs previous analyzed game';
  const magnitude = Math.abs(delta).toFixed(1);
  return `${delta > 0 ? '+' : '−'}${magnitude} vs previous analyzed game`;
}

function countWord(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

export function formatMistakeSummary(counts: Record<MoveClassification, number>): string {
  const total = counts.inaccuracy + counts.mistake + counts.miss + counts.blunder;
  if (total === 0) return 'Clean game — no mistakes flagged.';
  return [
    countWord(counts.inaccuracy, 'inaccuracy', 'inaccuracies'),
    countWord(counts.mistake, 'mistake', 'mistakes'),
    countWord(counts.miss, 'miss', 'misses'),
    countWord(counts.blunder, 'blunder', 'blunders'),
  ].join(' · ');
}
