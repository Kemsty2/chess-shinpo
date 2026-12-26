import {
  db as defaultDb,
  type AnalysisEntity,
  type ChessShinpoDB,
  type GameEntity,
} from '../../db/database';
import { getAnalysis } from '../../db/analysisRepositories';
import { getGame } from '../../db/repositories';
import { isAbortError } from '../../lib/abort';
import { parsePgn } from '../games/pgn';
import { analyzeGame, isGameAnalysisUpToDate } from './analyzeGame';
import {
  DEFAULT_CLASSIFICATION_THRESHOLDS,
  type ClassificationThresholds,
  type EngineClient,
} from './types';

export type BatchGameStatus = 'analyzed' | 'skipped' | 'failed' | 'cancelled';

export interface BatchGameResult {
  gameId: string;
  status: BatchGameStatus;
  error: string | null;
}

export interface BatchAnalysisProgress {
  total: number;
  depth: number;
  /** Number of games that have finished (analyzed, skipped, failed or cancelled). */
  processed: number;
  currentGameId: string | null;
  currentIndex: number | null;
  currentCompletedMoves: number;
  currentTotalMoves: number;
  results: BatchGameResult[];
}

export interface BatchAnalysisResult {
  total: number;
  depth: number;
  results: BatchGameResult[];
  analyzed: number;
  skipped: number;
  failed: number;
  cancelled: number;
  notStarted: number;
  /** True when the caller aborted the batch (before or during a game). */
  interrupted: boolean;
}

export interface AnalyzeGameBatchOptions {
  gameIds: string[];
  engine: EngineClient;
  depth: number;
  thresholds?: ClassificationThresholds;
  db?: ChessShinpoDB;
  signal?: AbortSignal;
  force?: boolean;
  now?: () => number;
  runAnalysis?: typeof analyzeGame;
  onProgress?: (progress: BatchAnalysisProgress) => void;
}

function totalMovesFor(game: GameEntity, analysis: AnalysisEntity | null): number {
  try {
    return parsePgn(game.pgn).moves.length;
  } catch {
    return analysis?.totalMoves ?? 0;
  }
}

function summarizeBatch(
  total: number,
  depth: number,
  results: BatchGameResult[],
  interrupted: boolean,
): BatchAnalysisResult {
  const counts = { analyzed: 0, skipped: 0, failed: 0, cancelled: 0 };
  for (const result of results) {
    if (result.status === 'analyzed') counts.analyzed += 1;
    else if (result.status === 'skipped') counts.skipped += 1;
    else if (result.status === 'failed') counts.failed += 1;
    else counts.cancelled += 1;
  }
  return {
    total,
    depth,
    results: results.map((result) => ({ ...result })),
    ...counts,
    notStarted: Math.max(0, total - results.length),
    interrupted,
  };
}

function notifyProgress(
  callback: ((progress: BatchAnalysisProgress) => void) | undefined,
  progress: BatchAnalysisProgress,
): void {
  if (!callback) return;
  try {
    callback(progress);
  } catch {
    // UI observer errors must never abort or fail the batch itself.
  }
}

/**
 * Analyzes a list of stored games sequentially with one engine, persisting and
 * resuming each game through `analyzeGame`. Completed games at the requested
 * depth and thresholds are skipped unless `force` is set. A per-game failure is
 * recorded and the batch moves on; aborting stops after marking the in-flight
 * game cancelled, leaving unstarted games untouched for a later resume.
 */
export async function analyzeGameBatch(
  options: AnalyzeGameBatchOptions,
): Promise<BatchAnalysisResult> {
  const {
    engine,
    depth,
    db = defaultDb,
    signal,
    force = false,
    now = () => Date.now(),
    runAnalysis = analyzeGame,
    onProgress,
  } = options;
  const thresholds = options.thresholds ?? DEFAULT_CLASSIFICATION_THRESHOLDS;

  if (!Number.isInteger(depth) || depth < 1) {
    throw new Error('Analysis depth must be a positive integer.');
  }

  const gameIds = Array.from(new Set(options.gameIds));
  const total = gameIds.length;
  const results: BatchGameResult[] = [];
  let interrupted = false;

  const emit = (current: {
    currentGameId: string | null;
    currentIndex: number | null;
    currentCompletedMoves?: number;
    currentTotalMoves?: number;
  }): void => {
    notifyProgress(onProgress, {
      total,
      depth,
      processed: results.length,
      currentGameId: current.currentGameId,
      currentIndex: current.currentIndex,
      currentCompletedMoves: current.currentCompletedMoves ?? 0,
      currentTotalMoves: current.currentTotalMoves ?? 0,
      results: results.map((result) => ({ ...result })),
    });
  };

  emit({ currentGameId: null, currentIndex: null });
  if (signal?.aborted) {
    interrupted = true;
    return summarizeBatch(total, depth, results, interrupted);
  }

  for (let index = 0; index < total; index += 1) {
    if (signal?.aborted) {
      interrupted = true;
      break;
    }

    const gameId = gameIds[index];
    if (gameId === undefined) continue;

    try {
      const game = await getGame(gameId, db);
      if (!game) {
        results.push({ gameId, status: 'failed', error: 'Game not found in your library.' });
        emit({ currentGameId: null, currentIndex: null });
        continue;
      }

      const existing = await getAnalysis(gameId, db);
      if (signal?.aborted) {
        interrupted = true;
        break;
      }

      if (!force) {
        const upToDate = await isGameAnalysisUpToDate({
          game,
          analysis: existing,
          depth,
          thresholds,
          db,
        });
        if (signal?.aborted) {
          interrupted = true;
          break;
        }
        if (upToDate) {
          results.push({ gameId, status: 'skipped', error: null });
          emit({ currentGameId: null, currentIndex: null });
          continue;
        }
      }

      emit({
        currentGameId: gameId,
        currentIndex: index,
        currentTotalMoves: totalMovesFor(game, existing),
      });

      await runAnalysis({
        gameId,
        engine,
        depth,
        thresholds,
        db,
        signal,
        force,
        now,
        onProgress: (progress) => {
          emit({
            currentGameId: gameId,
            currentIndex: index,
            currentCompletedMoves: progress.completedMoves,
            currentTotalMoves: progress.totalMoves,
          });
        },
      });
      results.push({ gameId, status: 'analyzed', error: null });
      emit({ currentGameId: null, currentIndex: null });
    } catch (error) {
      if (isAbortError(error) || signal?.aborted) {
        results.push({ gameId, status: 'cancelled', error: null });
        interrupted = true;
        emit({ currentGameId: null, currentIndex: null });
        break;
      }
      results.push({
        gameId,
        status: 'failed',
        error: error instanceof Error ? error.message : 'Analysis failed.',
      });
      emit({ currentGameId: null, currentIndex: null });
    }
  }

  return summarizeBatch(total, depth, results, interrupted);
}
