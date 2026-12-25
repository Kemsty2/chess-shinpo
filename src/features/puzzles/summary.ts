import type { PuzzleEntity } from '../../db/database';
import { isPuzzleDue, puzzleMastery } from './srs';
import { PUZZLE_THEMES, type PuzzleTheme } from './types';

export interface ThemeSummary {
  theme: PuzzleTheme;
  count: number;
  dueCount: number;
  weightedLoss: number;
  averageDrop: number;
  mastery: number;
  attempts: number;
  solved: number;
  lastDrilledAt: number | null;
}

function themeOrder(theme: PuzzleTheme): number {
  return PUZZLE_THEMES.indexOf(theme);
}

export function summarizeThemes(puzzles: PuzzleEntity[], now: number): ThemeSummary[] {
  const groups = new Map<PuzzleTheme, PuzzleEntity[]>();
  for (const puzzle of puzzles) {
    const list = groups.get(puzzle.theme) ?? [];
    list.push(puzzle);
    groups.set(puzzle.theme, list);
  }

  const summaries: ThemeSummary[] = [];
  for (const [theme, list] of groups) {
    const weightedLoss = list.reduce((sum, puzzle) => sum + puzzle.winPercentDrop, 0);
    const masteryTotal = list.reduce((sum, puzzle) => sum + puzzleMastery(puzzle.intervalDays), 0);
    const attempts = list.reduce((sum, puzzle) => sum + puzzle.timesSolved + puzzle.timesFailed, 0);
    const solved = list.reduce((sum, puzzle) => sum + puzzle.timesSolved, 0);
    const drilled = list
      .map((puzzle) => puzzle.lastReviewedAt)
      .filter((value): value is number => value !== null);
    summaries.push({
      theme,
      count: list.length,
      dueCount: list.filter((puzzle) => isPuzzleDue(puzzle, now)).length,
      weightedLoss,
      averageDrop: list.length > 0 ? weightedLoss / list.length : 0,
      mastery: list.length > 0 ? Math.round(masteryTotal / list.length) : 0,
      attempts,
      solved,
      lastDrilledAt: drilled.length > 0 ? Math.max(...drilled) : null,
    });
  }

  return summaries.sort(
    (a, b) =>
      b.weightedLoss - a.weightedLoss ||
      b.count - a.count ||
      themeOrder(a.theme) - themeOrder(b.theme),
  );
}

export function weakestTheme(summaries: ThemeSummary[]): ThemeSummary | null {
  return summaries[0] ?? null;
}

export function getDuePuzzles(
  puzzles: PuzzleEntity[],
  now: number,
  theme: PuzzleTheme | 'all' = 'all',
): PuzzleEntity[] {
  return puzzles
    .filter((puzzle) => isPuzzleDue(puzzle, now) && (theme === 'all' || puzzle.theme === theme))
    .sort(
      (a, b) =>
        a.dueAt - b.dueAt ||
        b.winPercentDrop - a.winPercentDrop ||
        a.ply - b.ply ||
        a.id.localeCompare(b.id),
    );
}

export function getThemeExamples(
  puzzles: PuzzleEntity[],
  theme: PuzzleTheme,
  limit = 4,
): PuzzleEntity[] {
  return puzzles
    .filter((puzzle) => puzzle.theme === theme)
    .sort((a, b) => b.winPercentDrop - a.winPercentDrop || a.ply - b.ply)
    .slice(0, limit);
}
