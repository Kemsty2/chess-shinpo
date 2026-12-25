import {
  db as defaultDb,
  type AnalysisEntity,
  type ChessShinpoDB,
  type MoveEvalEntity,
} from '../../db/database';
import {
  clearMoveEvals,
  getAnalysis,
  getCachedEval,
  getMoveEvals,
  putCachedEval,
  saveAnalysis,
  saveMoveEval,
  setGameAnalysisStatus,
} from '../../db/analysisRepositories';
import { getGame } from '../../db/repositories';
import { isAbortError, throwIfAborted } from '../../lib/abort';
import { parsePgn, type ParsedGame } from '../games/pgn';
import { computeMoveMetrics } from './eval';
import { getTerminalEvaluation, normalizeFen, uciToSan } from './fen';
import { detectMistakeTags } from './tags';
import {
  DEFAULT_ANALYSIS_DEPTH,
  DEFAULT_CLASSIFICATION_THRESHOLDS,
  type ClassificationThresholds,
  type EngineClient,
  type EngineEvaluation,
  type MoveClassification,
} from './types';

export interface AnalyzeGameOptions {
  gameId: string;
  engine: EngineClient;
  depth?: number;
  thresholds?: ClassificationThresholds;
  db?: ChessShinpoDB;
  signal?: AbortSignal;
  onProgress?: (progress: AnalysisProgress) => void;
  now?: () => number;
  /** Re-run even when a completed analysis at the same depth already exists. */
  force?: boolean;
}

export interface AnalysisProgress {
  gameId: string;
  completedMoves: number;
  totalMoves: number;
  ply: number;
  classification: MoveClassification;
}

export interface GameAnalysisResult {
  analysis: AnalysisEntity;
  moves: MoveEvalEntity[];
}

function emptyCounts(): Record<MoveClassification, number> {
  return { best: 0, good: 0, inaccuracy: 0, mistake: 0, blunder: 0 };
}

function summarizeMoves(moves: MoveEvalEntity[]): {
  counts: Record<MoveClassification, number>;
  accuracy: number | null;
  averageCpLoss: number | null;
} {
  const counts = emptyCounts();
  if (moves.length === 0) {
    return { counts, accuracy: null, averageCpLoss: null };
  }
  let totalDrop = 0;
  let totalCpLoss = 0;
  for (const move of moves) {
    counts[move.classification] += 1;
    totalDrop += move.winPercentDrop;
    totalCpLoss += move.cpLoss;
  }
  return {
    counts,
    accuracy: Math.min(100, Math.max(0, 100 - totalDrop / moves.length)),
    averageCpLoss: Math.round(totalCpLoss / moves.length),
  };
}

/**
 * Analyzes one stored game with the given engine, persisting progress after
 * every move. Evaluations are cached by normalized FEN + depth, and an
 * interrupted analysis resumes from its saved move rows without re-asking the
 * engine for cached positions.
 */
export async function analyzeGame(options: AnalyzeGameOptions): Promise<GameAnalysisResult> {
  const {
    gameId,
    engine,
    depth = DEFAULT_ANALYSIS_DEPTH,
    thresholds = DEFAULT_CLASSIFICATION_THRESHOLDS,
    db = defaultDb,
    signal,
    onProgress,
    now = () => Date.now(),
    force = false,
  } = options;

  if (!Number.isInteger(depth) || depth < 1) {
    throw new Error('Analysis depth must be a positive integer.');
  }
  throwIfAborted(signal);

  const game = await getGame(gameId, db);
  if (!game) {
    throw new Error(`Game not found: ${gameId}`);
  }

  const existing = await getAnalysis(gameId, db);
  if (
    !force &&
    existing &&
    existing.status === 'done' &&
    existing.depth === depth &&
    existing.analyzedMoves === existing.totalMoves
  ) {
    const moves = await getMoveEvals(gameId, db);
    if (moves.length === existing.totalMoves) {
      return { analysis: existing, moves };
    }
  }

  const timestamp = now();
  let parsed: ParsedGame;
  try {
    parsed = parsePgn(game.pgn);
  } catch (error) {
    const failed: AnalysisEntity = {
      gameId,
      depth,
      status: 'failed',
      totalMoves: 0,
      analyzedMoves: 0,
      accuracy: null,
      averageCpLoss: null,
      counts: emptyCounts(),
      error: error instanceof Error ? error.message : 'Could not read PGN.',
      createdAt: existing?.createdAt ?? timestamp,
      updatedAt: timestamp,
      completedAt: null,
    };
    await saveAnalysis(failed, db);
    await setGameAnalysisStatus(gameId, 'failed', db);
    throw error;
  }

  const totalMoves = parsed.moves.length;
  const resumingSameDepth = existing !== null && existing.depth === depth && !force;
  if (force || (existing !== null && existing.depth !== depth)) {
    await clearMoveEvals(gameId, db);
  }

  const existingRows = resumingSameDepth ? await getMoveEvals(gameId, db) : [];
  const existingByPly = new Map<number, MoveEvalEntity>();
  for (const row of existingRows) {
    existingByPly.set(row.ply, row);
  }

  let analysis: AnalysisEntity = {
    gameId,
    depth,
    status: 'running',
    totalMoves,
    analyzedMoves: 0,
    accuracy: null,
    averageCpLoss: null,
    counts: emptyCounts(),
    error: null,
    createdAt: resumingSameDepth && existing ? existing.createdAt : timestamp,
    updatedAt: timestamp,
    completedAt: null,
  };
  await saveAnalysis(analysis, db);
  await setGameAnalysisStatus(gameId, 'pending', db);

  const positions = [parsed.startFen, ...parsed.moves.map((move) => move.fenAfter)];
  const evaluationMemo = new Map<string, EngineEvaluation>();

  const resolvePosition = async (fen: string): Promise<EngineEvaluation> => {
    const normalized = normalizeFen(fen);
    if (!normalized) {
      throw new Error('Could not normalize a position from this game.');
    }
    const memoKey = `${normalized}|${depth}`;
    const memo = evaluationMemo.get(memoKey);
    if (memo) return memo;

    const terminal = getTerminalEvaluation(normalized);
    if (terminal) {
      evaluationMemo.set(memoKey, terminal);
      return terminal;
    }

    const cached = await getCachedEval(normalized, depth, db);
    if (cached) {
      evaluationMemo.set(memoKey, cached);
      return cached;
    }

    throwIfAborted(signal);
    const evaluation = await engine.evaluate({ fen: normalized, depth, signal });
    await putCachedEval(normalized, depth, evaluation, db, now());
    evaluationMemo.set(memoKey, evaluation);
    return evaluation;
  };

  const moves: MoveEvalEntity[] = [];
  let completedMoves = 0;

  try {
    for (let index = 0; index < parsed.moves.length; index += 1) {
      throwIfAborted(signal);
      const move = parsed.moves[index];
      const fenBefore = positions[index];
      const fenAfter = positions[index + 1];
      if (!move || !fenBefore || !fenAfter) {
        throw new Error('Game move data is incomplete.');
      }

      const reusable = existingByPly.get(move.ply);
      if (
        reusable &&
        reusable.depth === depth &&
        reusable.san === move.san &&
        reusable.uci === move.uci &&
        reusable.fenBefore === move.fenBefore &&
        reusable.fenAfter === move.fenAfter
      ) {
        moves.push(reusable);
        completedMoves += 1;
        analysis = {
          ...analysis,
          analyzedMoves: completedMoves,
          ...summarizeMoves(moves),
          updatedAt: now(),
        };
        await saveAnalysis(analysis, db);
        onProgress?.({
          gameId,
          completedMoves,
          totalMoves,
          ply: move.ply,
          classification: reusable.classification,
        });
        continue;
      }

      const evalBefore = await resolvePosition(fenBefore);
      const evalAfter = await resolvePosition(fenAfter);
      const metrics = computeMoveMetrics({
        evalBefore: evalBefore.score,
        evalAfter: evalAfter.score,
        playedUci: move.uci,
        bestMove: evalBefore.bestMove,
        thresholds,
      });
      const row: MoveEvalEntity = {
        gameId,
        ply: move.ply,
        moveNumber: move.moveNumber,
        color: move.color,
        san: move.san,
        uci: move.uci,
        from: move.from,
        to: move.to,
        fenBefore,
        fenAfter,
        evalBefore: evalBefore.score,
        evalAfter: evalAfter.score,
        bestMove: evalBefore.bestMove,
        bestMoveSan: uciToSan(fenBefore, evalBefore.bestMove),
        playedBest: metrics.playedBest,
        moverWinPercentBefore: metrics.moverWinPercentBefore,
        moverWinPercentAfter: metrics.moverWinPercentAfter,
        winPercentDrop: metrics.winPercentDrop,
        cpLoss: metrics.cpLoss,
        classification: metrics.classification,
        tags: detectMistakeTags({
          fenBefore,
          fenAfter,
          playedUci: move.uci,
          bestMove: evalBefore.bestMove,
          replyBestMove: evalAfter.bestMove,
          evalBefore: evalBefore.score,
          evalAfter: evalAfter.score,
          classification: metrics.classification,
        }),
        depth,
      };

      await saveMoveEval(row, db);
      existingByPly.set(row.ply, row);
      moves.push(row);
      completedMoves += 1;
      analysis = {
        ...analysis,
        analyzedMoves: completedMoves,
        ...summarizeMoves(moves),
        updatedAt: now(),
      };
      await saveAnalysis(analysis, db);
      onProgress?.({
        gameId,
        completedMoves,
        totalMoves,
        ply: move.ply,
        classification: row.classification,
      });
    }

    const completedAt = now();
    analysis = {
      ...analysis,
      status: 'done',
      analyzedMoves: completedMoves,
      ...summarizeMoves(moves),
      error: null,
      updatedAt: completedAt,
      completedAt,
    };
    await saveAnalysis(analysis, db);
    await setGameAnalysisStatus(gameId, 'done', db);
    return { analysis, moves };
  } catch (error) {
    if (isAbortError(error)) {
      const stoppedAt = now();
      analysis = {
        ...analysis,
        status: 'cancelled',
        analyzedMoves: completedMoves,
        ...summarizeMoves(moves),
        error: null,
        updatedAt: stoppedAt,
        completedAt: null,
      };
      await saveAnalysis(analysis, db);
      await setGameAnalysisStatus(gameId, 'pending', db);
      throw error;
    }
    const failedAt = now();
    analysis = {
      ...analysis,
      status: 'failed',
      analyzedMoves: completedMoves,
      ...summarizeMoves(moves),
      error: error instanceof Error ? error.message : 'Analysis failed.',
      updatedAt: failedAt,
      completedAt: null,
    };
    await saveAnalysis(analysis, db);
    await setGameAnalysisStatus(gameId, 'failed', db);
    throw error;
  }
}
