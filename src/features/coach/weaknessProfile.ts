import type { AnalysisEntity, GameEntity, MoveEvalEntity } from '../../db/database';
import { phaseForMoveNumber, type GamePhase } from '../progress/stats';
import { isSevereClassification } from '../analysis/types';
import type { MistakeTag } from '../analysis/types';
import { userMoveColor } from '../puzzles/generate';
import { PUZZLE_THEMES, type PuzzleTheme } from '../puzzles/types';
import type { OpeningWeakness, PhaseWeakness, ThemeWeakness, WeaknessProfile } from './types';

const PHASE_ORDER: readonly GamePhase[] = ['opening', 'middlegame', 'endgame'];
const TAG_THEMES: readonly MistakeTag[] = [
  'missed_mate',
  'allowed_mate',
  'missed_capture',
  'allowed_capture',
  'missed_fork',
];
const RECENT_ACCURACY_GAMES = 10;
const MAX_OPENINGS = 5;

export interface WeaknessProfileInput {
  games: GameEntity[];
  analyses: AnalysisEntity[];
  moveEvals: MoveEvalEntity[];
}

function roundOne(value: number): number {
  return Math.round(value * 10) / 10;
}

function average(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function analysisTime(analysis: AnalysisEntity): number {
  return analysis.completedAt ?? analysis.updatedAt;
}

function themesForMove(move: MoveEvalEntity): PuzzleTheme[] {
  const matched = TAG_THEMES.filter((tag) => move.tags.includes(tag));
  if (matched.length === 0) return ['positional'];
  return matched;
}

/**
 * Builds an aggregated weakness profile from completed analyses. Only
 * aggregate statistics leave the device; raw games and positions never do.
 */
export function buildWeaknessProfile(input: WeaknessProfileInput): WeaknessProfile {
  const { games, analyses, moveEvals } = input;
  const gamesById = new Map(games.map((game) => [game.id, game]));
  const doneAnalyses = analyses
    .filter((analysis) => analysis.status === 'done' && gamesById.has(analysis.gameId))
    .sort((a, b) => analysisTime(a) - analysisTime(b) || a.gameId.localeCompare(b.gameId));
  const analyzedGameIds = new Set(doneAnalyses.map((analysis) => analysis.gameId));

  const recentAccuracies = doneAnalyses
    .map((analysis) => analysis.accuracy)
    .filter((accuracy): accuracy is number => accuracy !== null && Number.isFinite(accuracy))
    .slice(-RECENT_ACCURACY_GAMES);
  const recentAccuracy = average(recentAccuracies);

  const userMoves: Array<{ game: GameEntity; move: MoveEvalEntity }> = [];
  for (const move of moveEvals) {
    if (!analyzedGameIds.has(move.gameId)) continue;
    const game = gamesById.get(move.gameId);
    if (!game) continue;
    if (move.color !== userMoveColor(game)) continue;
    userMoves.push({ game, move });
  }

  const themeBuckets = new Map<PuzzleTheme, { mistakes: number; weightedLoss: number }>();
  const phaseBuckets = new Map<GamePhase, { moves: number; blunders: number }>();
  for (const phase of PHASE_ORDER) phaseBuckets.set(phase, { moves: 0, blunders: 0 });

  let blunders = 0;
  for (const { move } of userMoves) {
    const phaseBucket = phaseBuckets.get(phaseForMoveNumber(move.moveNumber));
    if (phaseBucket) {
      phaseBucket.moves += 1;
      if (move.classification === 'blunder') phaseBucket.blunders += 1;
    }
    if (move.classification === 'blunder') blunders += 1;
    if (!isSevereClassification(move.classification)) continue;
    for (const theme of themesForMove(move)) {
      const bucket = themeBuckets.get(theme) ?? { mistakes: 0, weightedLoss: 0 };
      bucket.mistakes += 1;
      bucket.weightedLoss += Math.max(0, move.winPercentDrop);
      themeBuckets.set(theme, bucket);
    }
  }

  const themes: ThemeWeakness[] = PUZZLE_THEMES.filter(
    (theme) => (themeBuckets.get(theme)?.mistakes ?? 0) > 0,
  )
    .map((theme) => {
      const bucket = themeBuckets.get(theme) ?? { mistakes: 0, weightedLoss: 0 };
      return {
        theme,
        mistakes: bucket.mistakes,
        weightedLoss: roundOne(bucket.weightedLoss),
        averageLoss: bucket.mistakes > 0 ? roundOne(bucket.weightedLoss / bucket.mistakes) : 0,
      };
    })
    .sort(
      (a, b) =>
        b.weightedLoss - a.weightedLoss ||
        b.mistakes - a.mistakes ||
        PUZZLE_THEMES.indexOf(a.theme) - PUZZLE_THEMES.indexOf(b.theme),
    );

  const phases: PhaseWeakness[] = PHASE_ORDER.map((phase) => {
    const bucket = phaseBuckets.get(phase) ?? { moves: 0, blunders: 0 };
    return {
      phase,
      moves: bucket.moves,
      blunders: bucket.blunders,
      blunderRate: bucket.moves > 0 ? roundOne((bucket.blunders / bucket.moves) * 100) : null,
    };
  });

  const openingBuckets = new Map<string, { games: number; accuracies: number[] }>();
  for (const analysis of doneAnalyses) {
    const game = gamesById.get(analysis.gameId);
    if (!game) continue;
    const name = game.opening?.trim() || game.eco?.trim();
    if (!name) continue;
    const bucket = openingBuckets.get(name) ?? { games: 0, accuracies: [] };
    bucket.games += 1;
    if (analysis.accuracy !== null && Number.isFinite(analysis.accuracy)) {
      bucket.accuracies.push(analysis.accuracy);
    }
    openingBuckets.set(name, bucket);
  }
  const openings: OpeningWeakness[] = [...openingBuckets.entries()]
    .map(([name, bucket]) => {
      const accuracy = average(bucket.accuracies);
      return {
        name,
        games: bucket.games,
        accuracy: accuracy === null ? null : roundOne(accuracy),
      };
    })
    .sort((a, b) => {
      if (a.accuracy === null && b.accuracy === null) return b.games - a.games;
      if (a.accuracy === null) return 1;
      if (b.accuracy === null) return -1;
      return a.accuracy - b.accuracy || b.games - a.games;
    })
    .slice(0, MAX_OPENINGS);

  const totalUserMoves = userMoves.length;
  return {
    analyzedGames: doneAnalyses.length,
    totalGames: games.length,
    averageAccuracy: recentAccuracy === null ? null : roundOne(recentAccuracy),
    blunderRate: totalUserMoves > 0 ? roundOne((blunders / totalUserMoves) * 100) : null,
    themes,
    phases,
    openings,
    weakThemes: themes.map((entry) => entry.theme),
  };
}

/** Builds a weakness profile scoped to one analyzed game. */
export function buildGameWeaknessProfile(
  game: GameEntity,
  analysis: AnalysisEntity,
  moveEvals: MoveEvalEntity[],
): WeaknessProfile {
  return buildWeaknessProfile({
    games: [game],
    analyses: [analysis],
    moveEvals: moveEvals.filter((move) => move.gameId === game.id),
  });
}

/** Strips UI-only fields before sending the profile to the generation endpoint. */
export function toGenerationProfile(profile: WeaknessProfile): Omit<WeaknessProfile, 'weakThemes'> {
  return {
    analyzedGames: profile.analyzedGames,
    totalGames: profile.totalGames,
    averageAccuracy: profile.averageAccuracy,
    blunderRate: profile.blunderRate,
    themes: profile.themes.map((entry) => ({ ...entry })),
    phases: profile.phases.map((entry) => ({ ...entry })),
    openings: profile.openings.map((entry) => ({ ...entry })),
  };
}
