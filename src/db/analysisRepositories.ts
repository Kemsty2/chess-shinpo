import {
  db as defaultDb,
  type AnalysisEntity,
  type AnalysisStatus,
  type ChessShinpoDB,
  type EvalCacheEntity,
  type MoveEvalEntity,
} from './database';
import { normalizeFen, positionCacheKey } from '../features/analysis/fen';
import type { EngineEvaluation } from '../features/analysis/types';

export async function getCachedEval(
  fen: string,
  depth: number,
  db: ChessShinpoDB = defaultDb,
): Promise<EngineEvaluation | null> {
  const key = positionCacheKey(fen, depth);
  if (!key) return null;
  const row = await db.evalCache.get(key);
  if (!row) return null;
  return {
    score: row.score,
    bestMove: row.bestMove,
    pv: row.pv,
    depth: row.reachedDepth,
  };
}

export const EVAL_CACHE_MAX_ENTRIES = 20_000;

export async function putCachedEval(
  fen: string,
  depth: number,
  evaluation: EngineEvaluation,
  db: ChessShinpoDB = defaultDb,
  createdAt: number = Date.now(),
  maxEntries: number = EVAL_CACHE_MAX_ENTRIES,
): Promise<void> {
  const key = positionCacheKey(fen, depth);
  const normalized = normalizeFen(fen);
  if (!key || !normalized) {
    throw new Error('Invalid FEN');
  }
  const row: EvalCacheEntity = {
    key,
    fen: normalized,
    depth,
    reachedDepth: evaluation.depth,
    score: evaluation.score,
    bestMove: evaluation.bestMove,
    pv: evaluation.pv,
    createdAt,
  };
  await db.evalCache.put(row);

  const count = await db.evalCache.count();
  if (count > maxEntries) {
    const excess = count - Math.max(1, maxEntries);
    const oldestKeys = await db.evalCache.orderBy('createdAt').limit(excess).primaryKeys();
    if (oldestKeys.length > 0) {
      await db.evalCache.bulkDelete(oldestKeys);
    }
  }
}

export async function getAnalysis(
  gameId: string,
  db: ChessShinpoDB = defaultDb,
): Promise<AnalysisEntity | null> {
  return (await db.analyses.get(gameId)) ?? null;
}

export async function listAnalyses(db: ChessShinpoDB = defaultDb): Promise<AnalysisEntity[]> {
  return db.analyses.toArray();
}

export async function getMoveEvalsForGames(
  gameIds: string[],
  db: ChessShinpoDB = defaultDb,
): Promise<MoveEvalEntity[]> {
  if (gameIds.length === 0) return [];
  return db.moveEvals.where('gameId').anyOf(gameIds).toArray();
}

export async function saveAnalysis(
  analysis: AnalysisEntity,
  db: ChessShinpoDB = defaultDb,
): Promise<void> {
  await db.analyses.put(analysis);
}

export async function getMoveEvals(
  gameId: string,
  db: ChessShinpoDB = defaultDb,
): Promise<MoveEvalEntity[]> {
  const rows = await db.moveEvals.where('gameId').equals(gameId).toArray();
  return rows.sort((a, b) => a.ply - b.ply);
}

export async function saveMoveEval(
  move: MoveEvalEntity,
  db: ChessShinpoDB = defaultDb,
): Promise<void> {
  await db.moveEvals.put(move);
}

export async function saveMoveEvals(
  moves: MoveEvalEntity[],
  db: ChessShinpoDB = defaultDb,
): Promise<void> {
  if (moves.length === 0) return;
  await db.moveEvals.bulkPut(moves);
}

export async function clearMoveEvals(gameId: string, db: ChessShinpoDB = defaultDb): Promise<void> {
  await db.moveEvals.where('gameId').equals(gameId).delete();
}

export async function setGameAnalysisStatus(
  gameId: string,
  status: AnalysisStatus,
  db: ChessShinpoDB = defaultDb,
): Promise<void> {
  await db.games.update(gameId, { analysisStatus: status });
}
