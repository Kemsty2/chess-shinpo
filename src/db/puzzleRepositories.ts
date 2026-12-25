import {
  db as defaultDb,
  type ChessShinpoDB,
  type PuzzleEntity,
  type PuzzleReviewEvent,
  type PuzzleReviewResult,
} from './database';
import { getAnalysis, getMoveEvals } from './analysisRepositories';
import { getGame } from './repositories';
import { buildPuzzlesForGame } from '../features/puzzles/generate';
import { getDuePuzzles } from '../features/puzzles/summary';
import { reviewPuzzle } from '../features/puzzles/srs';
import type { PuzzleTheme } from '../features/puzzles/types';

function sortPuzzles(puzzles: PuzzleEntity[]): PuzzleEntity[] {
  return [...puzzles].sort(
    (a, b) =>
      a.dueAt - b.dueAt ||
      b.winPercentDrop - a.winPercentDrop ||
      a.id.localeCompare(b.id),
  );
}

export async function listPuzzles(db: ChessShinpoDB = defaultDb): Promise<PuzzleEntity[]> {
  return sortPuzzles(await db.puzzles.toArray());
}

export async function getPuzzle(
  id: string,
  db: ChessShinpoDB = defaultDb,
): Promise<PuzzleEntity | null> {
  return (await db.puzzles.get(id)) ?? null;
}

export async function getPuzzlesByTheme(
  theme: PuzzleTheme,
  db: ChessShinpoDB = defaultDb,
): Promise<PuzzleEntity[]> {
  return sortPuzzles(await db.puzzles.where('theme').equals(theme).toArray());
}

export async function listDuePuzzles(
  now: number,
  theme?: PuzzleTheme,
  db: ChessShinpoDB = defaultDb,
): Promise<PuzzleEntity[]> {
  const puzzles = await listPuzzles(db);
  return getDuePuzzles(puzzles, now, theme ?? 'all');
}

export async function clearPuzzlesForGame(
  gameId: string,
  db: ChessShinpoDB = defaultDb,
): Promise<void> {
  await db.puzzles.where('gameId').equals(gameId).delete();
}

/**
 * Rebuilds a game's puzzle rows from its completed analysis while preserving
 * review schedules for unchanged puzzles.
 */
export async function syncPuzzlesForGame(
  gameId: string,
  db: ChessShinpoDB = defaultDb,
  now: number = Date.now(),
): Promise<PuzzleEntity[]> {
  const game = await getGame(gameId, db);
  if (!game) return [];
  const existing = await db.puzzles.where('gameId').equals(gameId).toArray();
  const analysis = await getAnalysis(gameId, db);
  if (!analysis || analysis.status !== 'done') {
    return sortPuzzles(existing);
  }

  const moves = await getMoveEvals(gameId, db);
  const built = buildPuzzlesForGame(game, moves, now, existing);
  const builtIds = new Set(built.map((puzzle) => puzzle.id));
  const staleIds = existing.map((puzzle) => puzzle.id).filter((id) => !builtIds.has(id));
  await db.transaction('rw', db.puzzles, async () => {
    if (staleIds.length > 0) {
      await db.puzzles.bulkDelete(staleIds);
    }
    if (built.length > 0) {
      await db.puzzles.bulkPut(built);
    }
  });
  return built;
}

/** Backfills puzzles for every completed analysis in the local library. */
export async function syncPuzzlesFromAnalyses(
  db: ChessShinpoDB = defaultDb,
  now: number = Date.now(),
): Promise<number> {
  const done = await db.analyses.where('status').equals('done').toArray();
  let total = 0;
  for (const analysis of done) {
    const puzzles = await syncPuzzlesForGame(analysis.gameId, db, now);
    total += puzzles.length;
  }
  return total;
}

export async function recordPuzzleReview(
  puzzleId: string,
  result: PuzzleReviewResult,
  now: number = Date.now(),
  db: ChessShinpoDB = defaultDb,
): Promise<PuzzleEntity | null> {
  return db.transaction('rw', db.puzzles, db.reviewEvents, async () => {
    const existing = await db.puzzles.get(puzzleId);
    if (!existing) return null;
    const updated = reviewPuzzle(existing, result, now);
    const event: PuzzleReviewEvent = {
      puzzleId: existing.id,
      gameId: existing.gameId,
      theme: existing.theme,
      result,
      reviewedAt: now,
    };
    await db.puzzles.put(updated);
    await db.reviewEvents.add(event);
    return updated;
  });
}

export async function listReviewEvents(
  db: ChessShinpoDB = defaultDb,
): Promise<PuzzleReviewEvent[]> {
  const events = await db.reviewEvents.toArray();
  return events.sort((a, b) => b.reviewedAt - a.reviewedAt || (b.id ?? 0) - (a.id ?? 0));
}
