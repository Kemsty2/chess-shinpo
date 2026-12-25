import type { PuzzleEntity, PuzzleReviewResult } from '../../db/database';

export type ReviewGrade = 'again' | 'hard' | 'good' | 'easy';

export interface ReviewState {
  repetitions: number;
  intervalDays: number;
  easeFactor: number;
  lapses: number;
}

export interface ReviewSchedule extends ReviewState {
  dueAt: number;
  lastReviewedAt: number;
  lastResult: PuzzleReviewResult;
}

export const DAY_MS = 24 * 60 * 60 * 1000;
/** Failed puzzles come back later in the same session window, not immediately. */
export const RELEARN_DELAY_MS = 10 * 60 * 1000;
export const INITIAL_EASE_FACTOR = 2.5;
export const MIN_EASE_FACTOR = 1.3;
export const MAX_EASE_FACTOR = 3;
/** Interval at which a puzzle counts as fully mastered. */
export const MASTERY_INTERVAL_DAYS = 21;

function clampEase(value: number): number {
  return Math.min(MAX_EASE_FACTOR, Math.max(MIN_EASE_FACTOR, value));
}

function roundEase(value: number): number {
  return Math.round(clampEase(value) * 100) / 100;
}

export function gradeForResult(result: PuzzleReviewResult): 'good' | 'again' {
  return result === 'solved' ? 'good' : 'again';
}

/** Computes the next spaced-repetition schedule for a puzzle review grade. */
export function scheduleReview(
  previous: ReviewState,
  grade: ReviewGrade,
  now: number,
): ReviewSchedule {
  let { repetitions, intervalDays, easeFactor, lapses } = previous;

  switch (grade) {
    case 'again':
      repetitions = 0;
      intervalDays = 0;
      easeFactor = roundEase(easeFactor - 0.2);
      lapses += 1;
      return {
        repetitions,
        intervalDays,
        easeFactor,
        lapses,
        dueAt: now + RELEARN_DELAY_MS,
        lastReviewedAt: now,
        lastResult: 'failed',
      };
    case 'hard':
      easeFactor = roundEase(easeFactor - 0.15);
      intervalDays =
        repetitions === 0 ? 1 : Math.max(1, Math.round(intervalDays * 1.2));
      repetitions += 1;
      break;
    case 'easy':
      easeFactor = roundEase(easeFactor + 0.15);
      intervalDays =
        repetitions === 0
          ? 2
          : Math.max(1, Math.round(intervalDays * easeFactor * 1.3));
      repetitions += 1;
      break;
    case 'good':
    default:
      if (repetitions === 0) intervalDays = 1;
      else if (repetitions === 1) intervalDays = 6;
      else intervalDays = Math.max(1, Math.round(intervalDays * easeFactor));
      repetitions += 1;
      break;
  }

  return {
    repetitions,
    intervalDays,
    easeFactor,
    lapses,
    dueAt: now + intervalDays * DAY_MS,
    lastReviewedAt: now,
    lastResult: 'solved',
  };
}

/** Applies a solved/failed puzzle attempt to a puzzle row without mutating it. */
export function reviewPuzzle(
  puzzle: PuzzleEntity,
  result: PuzzleReviewResult,
  now: number,
): PuzzleEntity {
  const schedule = scheduleReview(puzzle, gradeForResult(result), now);
  return {
    ...puzzle,
    repetitions: schedule.repetitions,
    intervalDays: schedule.intervalDays,
    easeFactor: schedule.easeFactor,
    lapses: schedule.lapses,
    dueAt: schedule.dueAt,
    lastReviewedAt: schedule.lastReviewedAt,
    lastResult: schedule.lastResult,
    timesSolved: puzzle.timesSolved + (result === 'solved' ? 1 : 0),
    timesFailed: puzzle.timesFailed + (result === 'failed' ? 1 : 0),
    updatedAt: now,
  };
}

/** Mastery percentage (0-100) derived from the current interval. */
export function puzzleMastery(intervalDays: number): number {
  if (!Number.isFinite(intervalDays) || intervalDays <= 0) return 0;
  return Math.min(100, Math.round((intervalDays / MASTERY_INTERVAL_DAYS) * 100));
}

export function isPuzzleDue(puzzle: Pick<PuzzleEntity, 'dueAt'>, now: number): boolean {
  return puzzle.dueAt <= now;
}
