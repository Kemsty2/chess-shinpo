import {
  db as defaultDb,
  type AnalysisEntity,
  type ChessShinpoDB,
  type GameEntity,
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
import { syncPuzzlesForGame } from '../../db/puzzleRepositories';
import { isAbortError, throwIfAborted } from '../../lib/abort';
import { parsePgn, type ParsedGame, type ParsedMove } from '../games/pgn';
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

function summarizeMoves(
  moves: MoveEvalEntity[],
  userSide: 'w' | 'b',
): {
  counts: Record<MoveClassification, number>;
  accuracy: number | null;
  averageCpLoss: number | null;
} {
  const counts = emptyCounts();
  const userMoves = moves.filter((move) => move.color === userSide);
  if (userMoves.length === 0) {
    return { counts, accuracy: null, averageCpLoss: null };
  }
  let totalDrop = 0;
  let totalCpLoss = 0;
  for (const move of userMoves) {
    counts[move.classification] += 1;
    totalDrop += move.winPercentDrop;
    totalCpLoss += move.cpLoss;
  }
  return {
    counts,
    accuracy: Math.min(100, Math.max(0, 100 - totalDrop / userMoves.length)),
    averageCpLoss: Math.round(totalCpLoss / userMoves.length),
  };
}

function thresholdsEqual(
  stored: ClassificationThresholds | undefined,
  requested: ClassificationThresholds,
): boolean {
  if (!stored) return false;
  return (
    stored.inaccuracy === requested.inaccuracy &&
    stored.mistake === requested.mistake &&
    stored.blunder === requested.blunder
  );
}

function isReusableMove(row: MoveEvalEntity, move: ParsedMove, depth: number): boolean {
  return (
    row.depth === depth &&
    row.san === move.san &&
    row.uci === move.uci &&
    row.fenBefore === move.fenBefore &&
    row.fenAfter === move.fenAfter
  );
}

function movesMatchParsed(moves: MoveEvalEntity[], parsed: ParsedGame, depth: number): boolean {
  if (moves.length !== parsed.moves.length) return false;
  return moves.every((row, index) => {
    const move = parsed.moves[index];
    return move !== undefined && row.ply === move.ply && isReusableMove(row, move, depth);
  });
}

function isAnalysisCandidateUpToDate(
  analysis: AnalysisEntity | null,
  parsed: ParsedGame,
  depth: number,
  thresholds: ClassificationThresholds,
): boolean {
  return (
    analysis !== null &&
    analysis.status === 'done' &&
    analysis.depth === depth &&
    thresholdsEqual(analysis.thresholds, thresholds) &&
    analysis.totalMoves === parsed.moves.length &&
    analysis.analyzedMoves === analysis.totalMoves
  );
}

export interface GameAnalysisUpToDateInput {
  game: Pick<GameEntity, 'id' | 'pgn'>;
  analysis: AnalysisEntity | null;
  depth: number;
  thresholds?: ClassificationThresholds;
  db?: ChessShinpoDB;
  parsed?: ParsedGame;
  moves?: MoveEvalEntity[];
}

/**
 * Shared "can this analysis be reused as-is?" check: the stored analysis must
 * be complete for the requested depth and thresholds, and every persisted move
 * row must still match the parsed PGN at that depth. Used by both `analyzeGame`
 * and the batch runner so skipping and repair decisions stay aligned.
 */
export async function isGameAnalysisUpToDate(input: GameAnalysisUpToDateInput): Promise<boolean> {
  const {
    game,
    analysis,
    depth,
    thresholds = DEFAULT_CLASSIFICATION_THRESHOLDS,
    db = defaultDb,
    moves,
  } = input;
  let parsed = input.parsed;
  if (!parsed) {
    try {
      parsed = parsePgn(game.pgn);
    } catch {
      return false;
    }
  }
  if (!isAnalysisCandidateUpToDate(analysis, parsed, depth, thresholds)) return false;
  const storedMoves = moves ?? (await getMoveEvals(game.id, db));
  return movesMatchParsed(storedMoves, parsed, depth);
}

async function syncPuzzlesSafely(gameId: string, db: ChessShinpoDB, now: number): Promise<void> {
  try {
    await syncPuzzlesForGame(gameId, db, now);
  } catch {
    // Puzzles are derived data; the review pages can rebuild them later.
  }
}

function notifyProgress(
  callback: ((progress: AnalysisProgress) => void) | undefined,
  progress: AnalysisProgress,
): void {
  if (!callback) return;
  try {
    callback(progress);
  } catch {
    // Observer errors must never abort or fail the analysis itself.
  }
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
  const timestamp = now();
  const userSide: 'w' | 'b' = game.userColor === 'white' ? 'w' : 'b';

  let parsed: ParsedGame;
  try {
    parsed = parsePgn(game.pgn);
  } catch (error) {
    const failed: AnalysisEntity = {
      gameId,
      depth,
      thresholds: { ...thresholds },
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
  const sameThresholds = existing !== null && thresholdsEqual(existing.thresholds, thresholds);

  if (!force && existing && isAnalysisCandidateUpToDate(existing, parsed, depth, thresholds)) {
    const storedMoves = await getMoveEvals(gameId, db);
    if (movesMatchParsed(storedMoves, parsed, depth)) {
      await setGameAnalysisStatus(gameId, 'done', db);
      await syncPuzzlesSafely(gameId, db, timestamp);
      return { analysis: existing, moves: storedMoves };
    }
  }

  const resumingSameRun =
    existing !== null &&
    existing.depth === depth &&
    sameThresholds &&
    existing.totalMoves === totalMoves &&
    !force;
  if (!resumingSameRun) {
    await clearMoveEvals(gameId, db);
  }

  const existingRows = resumingSameRun ? await getMoveEvals(gameId, db) : [];
  const existingByPly = new Map<number, MoveEvalEntity>();
  for (const row of existingRows) {
    existingByPly.set(row.ply, row);
  }

  let analysis: AnalysisEntity = {
    gameId,
    depth,
    thresholds: { ...thresholds },
    status: 'running',
    totalMoves,
    analyzedMoves: 0,
    accuracy: null,
    averageCpLoss: null,
    counts: emptyCounts(),
    error: null,
    createdAt: resumingSameRun && existing ? existing.createdAt : timestamp,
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

    // Use the original FEN for terminal detection so the fifty-move counter is preserved.
    const terminal = getTerminalEvaluation(fen);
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
      if (reusable && isReusableMove(reusable, move, depth)) {
        moves.push(reusable);
        completedMoves += 1;
        analysis = {
          ...analysis,
          analyzedMoves: completedMoves,
          ...summarizeMoves(moves, userSide),
          updatedAt: now(),
        };
        await saveAnalysis(analysis, db);
        notifyProgress(onProgress, {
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
        bestLine:
          evalBefore.pv.length > 0
            ? [...evalBefore.pv]
            : evalBefore.bestMove
              ? [evalBefore.bestMove]
              : [],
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
        ...summarizeMoves(moves, userSide),
        updatedAt: now(),
      };
      await saveAnalysis(analysis, db);
      notifyProgress(onProgress, {
        gameId,
        completedMoves,
        totalMoves,
        ply: move.ply,
        classification: row.classification,
      });
    }

    throwIfAborted(signal);
    const completedAt = now();
    analysis = {
      ...analysis,
      status: 'done',
      analyzedMoves: completedMoves,
      ...summarizeMoves(moves, userSide),
      error: null,
      updatedAt: completedAt,
      completedAt,
    };
    await saveAnalysis(analysis, db);
    await setGameAnalysisStatus(gameId, 'done', db);
    await syncPuzzlesSafely(gameId, db, completedAt);
    return { analysis, moves };
  } catch (error) {
    const savedMoves = await getMoveEvals(gameId, db);
    const summary = summarizeMoves(savedMoves, userSide);
    if (isAbortError(error) || signal?.aborted) {
      const stoppedAt = now();
      analysis = {
        ...analysis,
        status: 'cancelled',
        analyzedMoves: savedMoves.length,
        ...summary,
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
      analyzedMoves: savedMoves.length,
      ...summary,
      error: error instanceof Error ? error.message : 'Analysis failed.',
      updatedAt: failedAt,
      completedAt: null,
    };
    await saveAnalysis(analysis, db);
    await setGameAnalysisStatus(gameId, 'failed', db);
    throw error;
  }
}
