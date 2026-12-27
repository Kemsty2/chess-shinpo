import {
  db as defaultDb,
  type AnalysisEntity,
  type ChessShinpoDB,
  type GameEntity,
} from '../../db/database';
import { getAnalysis } from '../../db/analysisRepositories';
import { getGame } from '../../db/repositories';
import { t } from '../../i18n';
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

export interface BatchActiveGameProgress {
  gameId: string;
  index: number;
  completedMoves: number;
  totalMoves: number;
}

export interface BatchAnalysisProgress {
  total: number;
  depth: number;
  /** Number of games that have finished (analyzed, skipped, failed or cancelled). */
  processed: number;
  /** First active game, kept for single-worker progress consumers. */
  currentGameId: string | null;
  currentIndex: number | null;
  currentCompletedMoves: number;
  currentTotalMoves: number;
  /** Games currently being analyzed (more than one when running in parallel). */
  active: BatchActiveGameProgress[];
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
  /** Single engine used for sequential runs. */
  engine?: EngineClient;
  /** Engine pool for parallel runs; falls back to `[engine]` when omitted. */
  engines?: EngineClient[];
  /** Max games analyzed at once. Defaults to 1 and is capped by the engine pool. */
  concurrency?: number;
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
 * Analyzes a list of stored games with one engine per worker, persisting and
 * resuming each game through `analyzeGame`. Completed games at the requested
 * depth and thresholds are skipped unless `force` is set. A per-game failure is
 * recorded and the batch moves on; aborting stops new games and marks only the
 * in-flight games cancelled, leaving unstarted games untouched for a later resume.
 */
export async function analyzeGameBatch(
  options: AnalyzeGameBatchOptions,
): Promise<BatchAnalysisResult> {
  const {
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
    throw new Error(t('common.engineErrors.depth'));
  }

  const gameIds = Array.from(new Set(options.gameIds));
  const total = gameIds.length;
  const providedEngines =
    options.engines && options.engines.length > 0
      ? options.engines
      : options.engine
        ? [options.engine]
        : [];
  if (total > 0 && providedEngines.length === 0) {
    throw new Error(t('games.batch.engineRequired'));
  }

  const workerCount = Math.max(
    1,
    Math.min(options.concurrency ?? 1, providedEngines.length || 1, total || 1),
  );
  const resultsByIndex: Array<BatchGameResult | undefined> = new Array(total);
  const active = new Map<number, BatchActiveGameProgress>();
  let nextIndex = 0;
  let processed = 0;
  let interrupted = false;

  const completedResults = (): BatchGameResult[] =>
    resultsByIndex.filter((result): result is BatchGameResult => result !== undefined);

  const emit = (): void => {
    const activeList = [...active.values()].sort((a, b) => a.index - b.index);
    const first = activeList[0];
    notifyProgress(onProgress, {
      total,
      depth,
      processed,
      currentGameId: first?.gameId ?? null,
      currentIndex: first?.index ?? null,
      currentCompletedMoves: first?.completedMoves ?? 0,
      currentTotalMoves: first?.totalMoves ?? 0,
      active: activeList.map((item) => ({ ...item })),
      results: completedResults().map((result) => ({ ...result })),
    });
  };

  const recordResult = (index: number, result: BatchGameResult): void => {
    resultsByIndex[index] = result;
    processed += 1;
    emit();
  };

  emit();
  if (signal?.aborted) {
    return summarizeBatch(total, depth, completedResults(), true);
  }

  const runWorker = async (engine: EngineClient): Promise<void> => {
    while (true) {
      if (nextIndex >= total) return;
      if (signal?.aborted) {
        interrupted = true;
        return;
      }

      const index = nextIndex;
      nextIndex += 1;
      const gameId = gameIds[index];
      if (gameId === undefined) continue;

      try {
        const game = await getGame(gameId, db);
        if (!game) {
          recordResult(index, {
            gameId,
            status: 'failed',
            error: t('games.batch.gameNotFound'),
          });
          continue;
        }

        const existing = await getAnalysis(gameId, db);
        if (signal?.aborted) {
          interrupted = true;
          return;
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
            return;
          }
          if (upToDate) {
            recordResult(index, { gameId, status: 'skipped', error: null });
            continue;
          }
        }

        active.set(index, {
          gameId,
          index,
          completedMoves: 0,
          totalMoves: totalMovesFor(game, existing),
        });
        emit();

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
            const current = active.get(index);
            if (current) {
              active.set(index, {
                ...current,
                completedMoves: progress.completedMoves,
                totalMoves: progress.totalMoves,
              });
            }
            emit();
          },
        });

        active.delete(index);
        recordResult(index, { gameId, status: 'analyzed', error: null });
      } catch (error) {
        const wasActive = active.delete(index);
        if (isAbortError(error) || signal?.aborted) {
          if (wasActive) {
            recordResult(index, { gameId, status: 'cancelled', error: null });
          }
          interrupted = true;
          return;
        }
        recordResult(index, {
          gameId,
          status: 'failed',
          error: error instanceof Error ? error.message : t('common.engineErrors.analysisFailed'),
        });
      }
    }
  };

  const workers = Array.from({ length: workerCount }, (_, workerIndex) => {
    const engine = providedEngines[workerIndex] ?? providedEngines[0];
    if (!engine) throw new Error(t('games.batch.engineRequired'));
    return runWorker(engine);
  });
  await Promise.all(workers);

  return summarizeBatch(total, depth, completedResults(), interrupted);
}
