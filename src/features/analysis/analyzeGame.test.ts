import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ChessShinpoDB, type GameEntity } from '../../db/database';
import { getAnalysis, getMoveEvals, setGameAnalysisStatus } from '../../db/analysisRepositories';
import { getGame, upsertGames } from '../../db/repositories';
import { USERNAME, makeRecord } from '../../test/fixtures/chesscom';
import { FakeEngine } from '../../test/fixtures/analysis';
import { mapChesscomGame } from '../import/gameMapper';
import { parsePgn } from '../games/pgn';
import { accuracyFromMoveAccuracies, moveAccuracyFromEvals, winPercentForSide } from './eval';
import { normalizeFen } from './fen';
import type { EngineEvaluation } from './types';
import { analyzeGame, type AnalysisProgress } from './analyzeGame';

let db: ChessShinpoDB;

function gameFor(pgn: string, id = 'game-loss-1'): GameEntity {
  const mapped = mapChesscomGame(makeRecord({ uuid: id, pgn }), USERNAME, 1000);
  if (!mapped) throw new Error('fixture did not map');
  return mapped;
}

function normalizedPositions(pgn: string): string[] {
  const parsed = parsePgn(pgn);
  return [parsed.startFen, ...parsed.moves.map((move) => move.fenAfter)].map((fen) => {
    const normalized = normalizeFen(fen);
    if (!normalized) throw new Error(`invalid fixture FEN: ${fen}`);
    return normalized;
  });
}

function makeEngineForPgn(pgn: string, specs: Array<EngineEvaluation | null>): FakeEngine {
  const fens = normalizedPositions(pgn);
  const byFen = new Map<string, EngineEvaluation>();
  specs.forEach((spec, index) => {
    const fen = fens[index];
    if (spec && fen) byFen.set(fen, spec);
  });
  return new FakeEngine((request) => {
    const result = byFen.get(request.fen);
    if (!result) throw new Error(`Unexpected engine call for ${request.fen}`);
    return { ...result, depth: result.depth || request.depth };
  });
}

function bestMoveEngine(pgn: string): FakeEngine {
  const parsed = parsePgn(pgn);
  const fens = normalizedPositions(pgn);
  return new FakeEngine((request) => {
    const index = fens.indexOf(request.fen);
    const next = index >= 0 ? parsed.moves[index] : undefined;
    return {
      score: { type: 'cp', value: 0 },
      bestMove: next?.uci ?? null,
      pv: next ? [next.uci] : [],
      depth: request.depth,
    };
  });
}

beforeEach(() => {
  db = new ChessShinpoDB(`chess-shinpo-analyze-test-${Math.random().toString(36).slice(2)}`);
});

afterEach(async () => {
  await db.delete();
});

describe('analyzeGame', () => {
  it('classifies moves, persists evals and analysis, and reports progress', async () => {
    const pgn = '[Event "Test"]\n\n1. e4 Nf6 *';
    const game = gameFor(pgn);
    await upsertGames([game], db);
    const engine = makeEngineForPgn(pgn, [
      { score: { type: 'cp', value: 20 }, bestMove: 'e2e4', pv: ['e2e4'], depth: 0 },
      { score: { type: 'cp', value: -20 }, bestMove: 'e7e5', pv: ['e7e5'], depth: 0 },
      { score: { type: 'mate', value: 2 }, bestMove: 'd2d4', pv: ['d2d4'], depth: 0 },
    ]);
    const progress: AnalysisProgress[] = [];

    const result = await analyzeGame({
      gameId: game.id,
      engine,
      db,
      depth: 10,
      now: () => 5000,
      onProgress: (entry) => progress.push(entry),
    });

    const drop = winPercentForSide({ type: 'cp', value: -20 });
    expect(result.analysis).toMatchObject({
      gameId: game.id,
      depth: 10,
      status: 'done',
      totalMoves: 2,
      analyzedMoves: 2,
      counts: {
        brilliant: 0,
        great: 0,
        tricky: 0,
        best: 0,
        excellent: 0,
        good: 0,
        book: 1,
        inaccuracy: 0,
        mistake: 0,
        miss: 0,
        blunder: 0,
      },
      error: null,
      createdAt: 5000,
      updatedAt: 5000,
      completedAt: 5000,
      averageCpLoss: 0,
    });
    expect(result.analysis.accuracy).toBe(100);

    expect(result.moves).toHaveLength(2);
    expect(result.moves[0]).toMatchObject({
      gameId: game.id,
      ply: 1,
      moveNumber: 1,
      color: 'w',
      san: 'e4',
      uci: 'e2e4',
      from: 'e2',
      to: 'e4',
      evalBefore: { type: 'cp', value: 20 },
      evalAfter: { type: 'cp', value: -20 },
      bestMove: 'e2e4',
      bestMoveSan: 'e4',
      bestLine: ['e2e4'],
      playedBest: true,
      cpLoss: 0,
      classification: 'book',
      tags: [],
      depth: 10,
    });
    expect(result.moves[0]?.winPercentDrop).toBeCloseTo(0, 5);

    expect(result.moves[1]).toMatchObject({
      gameId: game.id,
      ply: 2,
      moveNumber: 1,
      color: 'b',
      san: 'Nf6',
      uci: 'g8f6',
      bestMove: 'e7e5',
      bestMoveSan: 'e5',
      playedBest: false,
      evalBefore: { type: 'cp', value: -20 },
      evalAfter: { type: 'mate', value: 2 },
      cpLoss: 9980,
      classification: 'blunder',
      tags: ['allowed_mate'],
      depth: 10,
    });
    expect(result.moves[1]?.moverWinPercentBefore).toBeCloseTo(drop, 5);
    expect(result.moves[1]?.moverWinPercentAfter).toBe(0);
    expect(result.moves[1]?.winPercentDrop).toBeCloseTo(drop, 5);

    expect(progress).toEqual([
      { gameId: game.id, completedMoves: 1, totalMoves: 2, ply: 1, classification: 'book' },
      { gameId: game.id, completedMoves: 2, totalMoves: 2, ply: 2, classification: 'blunder' },
    ]);
    expect(engine.calls).toHaveLength(3);
    expect(engine.calls.every((call) => call.depth === 10)).toBe(true);
    expect(engine.calls[0]?.fen).toBe(normalizedPositions(pgn)[0]);

    expect(await getAnalysis(game.id, db)).toEqual(result.analysis);
    expect(await getMoveEvals(game.id, db)).toEqual(result.moves);
    expect((await getGame(game.id, db))?.analysisStatus).toBe('done');
    expect(await db.evalCache.count()).toBe(3);
  });

  it('stores a best-move-only line when the engine returns no principal variation', async () => {
    const pgn = '[Event "Test"]\n\n1. e4 *';
    const game = gameFor(pgn, 'no-pv');
    await upsertGames([game], db);
    const engine = makeEngineForPgn(pgn, [
      { score: { type: 'cp', value: 20 }, bestMove: 'e2e4', pv: [], depth: 0 },
      { score: { type: 'cp', value: -20 }, bestMove: null, pv: [], depth: 0 },
    ]);

    const result = await analyzeGame({ gameId: game.id, engine, db, depth: 8, now: () => 1000 });
    expect(result.moves[0]?.bestLine).toEqual(['e2e4']);
  });

  it('handles a checkmate final position without asking the engine to analyze it', async () => {
    const pgn = '[Event "Test"]\n\n1. f3 e5 2. g4 Qh4# 1-0';
    const game = gameFor(pgn, 'fools-mate');
    await upsertGames([game], db);
    const engine = makeEngineForPgn(pgn, [
      { score: { type: 'cp', value: 10 }, bestMove: 'f2f3', pv: ['f2f3'], depth: 0 },
      { score: { type: 'cp', value: -10 }, bestMove: 'e7e5', pv: ['e7e5'], depth: 0 },
      { score: { type: 'cp', value: 10 }, bestMove: 'e2e4', pv: ['e2e4'], depth: 0 },
      { score: { type: 'mate', value: 1 }, bestMove: 'd8h4', pv: ['d8h4'], depth: 0 },
      null,
    ]);

    const result = await analyzeGame({ gameId: game.id, engine, db, depth: 8, now: () => 1000 });

    expect(engine.calls).toHaveLength(4);
    const finalFen = normalizedPositions(pgn).at(-1);
    expect(engine.calls.map((call) => call.fen)).not.toContain(finalFen);
    expect(result.moves).toHaveLength(4);
    expect(result.moves[2]).toMatchObject({
      san: 'g4',
      bestMove: 'e2e4',
      bestMoveSan: 'e4',
      playedBest: false,
      classification: 'blunder',
      tags: ['allowed_mate'],
      cpLoss: 10010,
    });
    expect(result.moves[2]?.winPercentDrop).toBeCloseTo(
      winPercentForSide({ type: 'cp', value: 10 }),
      5,
    );
    expect(result.moves[3]).toMatchObject({
      san: 'Qh4#',
      uci: 'd8h4',
      playedBest: true,
      classification: 'best',
      tags: [],
      cpLoss: 0,
      evalAfter: { type: 'mate', value: 0 },
    });
    expect(result.analysis.counts).toEqual({
      brilliant: 0,
      great: 0,
      tricky: 0,
      best: 1,
      excellent: 0,
      good: 0,
      book: 0,
      inaccuracy: 0,
      mistake: 0,
      miss: 0,
      blunder: 1,
    });
    const whiteAccuracies = [
      moveAccuracyFromEvals({ type: 'cp', value: 10 }, { type: 'cp', value: -10 }),
      moveAccuracyFromEvals({ type: 'cp', value: 10 }, { type: 'mate', value: 1 }),
    ];
    expect(result.analysis.accuracy).toBeCloseTo(
      accuracyFromMoveAccuracies(whiteAccuracies) ?? Number.NaN,
      5,
    );
  });

  it('reuses FEN + depth cache entries across games and misses on a new depth', async () => {
    const pgnA = '[Event "Test"]\n\n1. e4 *';
    const pgnB = '[Event "Test"]\n\n1. e4 e5 *';
    const gameA = gameFor(pgnA, 'cache-a');
    const gameB = gameFor(pgnB, 'cache-b');
    await upsertGames([gameA, gameB], db);
    const engine = bestMoveEngine(pgnB);

    await analyzeGame({ gameId: gameA.id, engine, db, depth: 10, now: () => 1000 });
    expect(engine.calls).toHaveLength(2);

    await analyzeGame({ gameId: gameB.id, engine, db, depth: 10, now: () => 1000 });
    expect(engine.calls).toHaveLength(3);
    expect(engine.calls[2]?.fen).toBe(normalizedPositions(pgnB).at(-1));

    await analyzeGame({ gameId: gameA.id, engine, db, depth: 14, now: () => 1000 });
    expect(engine.calls).toHaveLength(5);
    expect(engine.calls.slice(3).map((call) => call.depth)).toEqual([14, 14]);
    expect((await getAnalysis(gameA.id, db))?.depth).toBe(14);
  });

  it('skips a completed analysis at the same depth and re-runs when forced', async () => {
    const pgn = '[Event "Test"]\n\n1. e4 *';
    const game = gameFor(pgn, 'skip-game');
    await upsertGames([game], db);
    const engine = bestMoveEngine(pgn);

    const first = await analyzeGame({ gameId: game.id, engine, db, depth: 8, now: () => 1000 });
    expect(engine.calls).toHaveLength(2);

    await setGameAnalysisStatus(game.id, 'pending', db);
    const second = await analyzeGame({ gameId: game.id, engine, db, depth: 8, now: () => 2000 });
    expect(engine.calls).toHaveLength(2);
    expect(second).toEqual(first);
    expect((await getGame(game.id, db))?.analysisStatus).toBe('done');

    const progress: AnalysisProgress[] = [];
    const forced = await analyzeGame({
      gameId: game.id,
      engine,
      db,
      depth: 8,
      now: () => 3000,
      force: true,
      onProgress: (entry) => progress.push(entry),
    });
    expect(engine.calls).toHaveLength(2);
    expect(forced.analysis.status).toBe('done');
    expect(forced.analysis.updatedAt).toBe(3000);
    expect(forced.moves).toHaveLength(1);
    expect(progress.map((entry) => entry.ply)).toEqual([1]);
  });

  it('cancels with partial progress saved and resumes without re-evaluating cached positions', async () => {
    const pgn = '[Event "Test"]\n\n1. e4 e5 2. Nf3 Nc6 *';
    const game = gameFor(pgn, 'resume-game');
    await upsertGames([game], db);
    const engine = bestMoveEngine(pgn);
    const controller = new AbortController();
    const progress: AnalysisProgress[] = [];

    await expect(
      analyzeGame({
        gameId: game.id,
        engine,
        db,
        depth: 8,
        signal: controller.signal,
        onProgress: (entry) => {
          progress.push(entry);
          if (entry.completedMoves === 2) controller.abort();
        },
      }),
    ).rejects.toMatchObject({ name: 'AbortError' });

    expect(progress.map((entry) => entry.completedMoves)).toEqual([1, 2]);
    expect(engine.calls).toHaveLength(3);
    expect(await getAnalysis(game.id, db)).toMatchObject({
      status: 'cancelled',
      analyzedMoves: 2,
      totalMoves: 4,
    });
    expect((await getMoveEvals(game.id, db)).map((move) => move.ply)).toEqual([1, 2]);
    expect((await getGame(game.id, db))?.analysisStatus).toBe('pending');

    const resumedProgress: AnalysisProgress[] = [];
    const result = await analyzeGame({
      gameId: game.id,
      engine,
      db,
      depth: 8,
      now: () => 5000,
      onProgress: (entry) => resumedProgress.push(entry),
    });

    expect(result.analysis).toMatchObject({
      status: 'done',
      totalMoves: 4,
      analyzedMoves: 4,
      counts: {
        brilliant: 0,
        great: 0,
        tricky: 0,
        best: 0,
        excellent: 0,
        good: 0,
        book: 2,
        inaccuracy: 0,
        mistake: 0,
        miss: 0,
        blunder: 0,
      },
      averageCpLoss: 0,
    });
    expect(result.analysis.accuracy).toBe(100);
    expect(resumedProgress.map((entry) => entry.completedMoves)).toEqual([1, 2, 3, 4]);
    expect(engine.calls).toHaveLength(5);
    expect(new Set(engine.calls.map((call) => call.fen)).size).toBe(5);
    expect((await getMoveEvals(game.id, db)).map((move) => move.ply)).toEqual([1, 2, 3, 4]);
    expect((await getGame(game.id, db))?.analysisStatus).toBe('done');
  });

  it('re-analyzes when a re-synced game has a new PGN', async () => {
    const pgnA = '[Event "Test"]\n\n1. e4 *';
    const pgnB = '[Event "Test"]\n\n1. e4 e5 *';
    const game = gameFor(pgnA, 'changed-pgn');
    await upsertGames([game], db);
    const engine = bestMoveEngine(pgnB);

    const first = await analyzeGame({ gameId: game.id, engine, db, depth: 8, now: () => 1000 });
    expect(first.moves).toHaveLength(1);
    expect(engine.calls).toHaveLength(2);

    await upsertGames([gameFor(pgnB, 'changed-pgn')], db);
    const second = await analyzeGame({ gameId: game.id, engine, db, depth: 8, now: () => 2000 });

    expect(second.analysis).toMatchObject({ status: 'done', totalMoves: 2, analyzedMoves: 2 });
    expect(second.moves.map((move) => move.uci)).toEqual(['e2e4', 'e7e5']);
    expect(engine.calls).toHaveLength(3);
    expect((await getGame(game.id, db))?.analysisStatus).toBe('done');
  });

  it('re-runs classifications when thresholds change at the same depth', async () => {
    const pgn = '[Event "Test"]\n\n1. h3 *';
    const game = gameFor(pgn, 'thresholds-game');
    await upsertGames([game], db);
    const engine = makeEngineForPgn(pgn, [
      { score: { type: 'cp', value: 0 }, bestMove: null, pv: [], depth: 0 },
      { score: { type: 'cp', value: 100 }, bestMove: null, pv: [], depth: 0 },
    ]);

    const first = await analyzeGame({ gameId: game.id, engine, db, depth: 8, now: () => 1000 });
    expect(first.moves[0]?.classification).toBe('good');
    expect(first.analysis.thresholds).toEqual({
      excellent: 2,
      inaccuracy: 10,
      mistake: 20,
      miss: 25,
      blunder: 30,
    });
    expect(engine.calls).toHaveLength(2);

    const second = await analyzeGame({
      gameId: game.id,
      engine,
      db,
      depth: 8,
      thresholds: { excellent: 2, inaccuracy: 5, mistake: 20, miss: 25, blunder: 30 },
      now: () => 2000,
    });
    expect(second.moves[0]?.classification).toBe('inaccuracy');
    expect(second.analysis.thresholds).toEqual({
      excellent: 2,
      inaccuracy: 5,
      mistake: 20,
      miss: 25,
      blunder: 30,
    });
    expect(engine.calls).toHaveLength(2);
  });

  it('keeps saved progress when cancelled while replaying existing rows', async () => {
    const pgn = '[Event "Test"]\n\n1. e4 e5 2. Nf3 Nc6 *';
    const game = gameFor(pgn, 'resume-replay-abort');
    await upsertGames([game], db);
    const engine = bestMoveEngine(pgn);
    const controller = new AbortController();

    await expect(
      analyzeGame({
        gameId: game.id,
        engine,
        db,
        depth: 8,
        signal: controller.signal,
        onProgress: (entry) => {
          if (entry.completedMoves === 2) controller.abort();
        },
      }),
    ).rejects.toMatchObject({ name: 'AbortError' });
    expect(engine.calls).toHaveLength(3);

    const replayController = new AbortController();
    await expect(
      analyzeGame({
        gameId: game.id,
        engine,
        db,
        depth: 8,
        signal: replayController.signal,
        onProgress: (entry) => {
          if (entry.completedMoves === 1) replayController.abort();
        },
      }),
    ).rejects.toMatchObject({ name: 'AbortError' });

    expect(await getAnalysis(game.id, db)).toMatchObject({
      status: 'cancelled',
      analyzedMoves: 2,
      totalMoves: 4,
    });
    expect((await getMoveEvals(game.id, db)).map((move) => move.ply)).toEqual([1, 2]);
    expect(engine.calls).toHaveLength(3);

    const result = await analyzeGame({
      gameId: game.id,
      engine,
      db,
      depth: 8,
      now: () => 5000,
    });
    expect(result.analysis.status).toBe('done');
    expect(result.analysis.analyzedMoves).toBe(4);
    expect(engine.calls).toHaveLength(5);
  });

  it('treats an abort raised during the final progress callback as cancelled', async () => {
    const pgn = '[Event "Test"]\n\n1. e4 *';
    const game = gameFor(pgn, 'abort-last');
    await upsertGames([game], db);
    const engine = bestMoveEngine(pgn);
    const controller = new AbortController();

    await expect(
      analyzeGame({
        gameId: game.id,
        engine,
        db,
        depth: 8,
        signal: controller.signal,
        onProgress: () => controller.abort(),
      }),
    ).rejects.toMatchObject({ name: 'AbortError' });

    expect(await getAnalysis(game.id, db)).toMatchObject({
      status: 'cancelled',
      analyzedMoves: 1,
      totalMoves: 1,
    });
    expect((await getMoveEvals(game.id, db)).map((move) => move.ply)).toEqual([1]);
    expect((await getGame(game.id, db))?.analysisStatus).toBe('pending');
  });

  it('ignores errors thrown by the progress callback', async () => {
    const pgn = '[Event "Test"]\n\n1. e4 *';
    const game = gameFor(pgn, 'progress-throws');
    await upsertGames([game], db);
    const engine = bestMoveEngine(pgn);

    const result = await analyzeGame({
      gameId: game.id,
      engine,
      db,
      depth: 8,
      onProgress: () => {
        throw new Error('ui broken');
      },
    });

    expect(result.analysis.status).toBe('done');
    expect(result.moves).toHaveLength(1);
  });

  it('does nothing when the signal is already aborted', async () => {
    const pgn = '[Event "Test"]\n\n1. e4 *';
    const game = gameFor(pgn, 'pre-aborted');
    await upsertGames([game], db);
    const engine = bestMoveEngine(pgn);
    const controller = new AbortController();
    controller.abort();

    await expect(
      analyzeGame({ gameId: game.id, engine, db, signal: controller.signal }),
    ).rejects.toMatchObject({ name: 'AbortError' });

    expect(engine.calls).toEqual([]);
    expect(await getAnalysis(game.id, db)).toBeNull();
    expect((await getGame(game.id, db))?.analysisStatus).toBe('pending');
  });

  it('marks the run cancelled when the engine rejects after the signal aborts', async () => {
    const pgn = '[Event "Test"]\n\n1. e4 *';
    const game = gameFor(pgn, 'abort-dispose');
    await upsertGames([game], db);
    const controller = new AbortController();
    const engine = new FakeEngine(() => {
      controller.abort();
      throw new Error('Engine has been disposed.');
    });

    await expect(
      analyzeGame({
        gameId: game.id,
        engine,
        db,
        depth: 8,
        signal: controller.signal,
        now: () => 6500,
      }),
    ).rejects.toThrow('Engine has been disposed.');

    expect(await getAnalysis(game.id, db)).toMatchObject({
      status: 'cancelled',
      analyzedMoves: 0,
      totalMoves: 1,
      error: null,
      completedAt: null,
    });
    expect((await getGame(game.id, db))?.analysisStatus).toBe('pending');
  });

  it('records a failed analysis when the engine fails', async () => {
    const pgn = '[Event "Test"]\n\n1. e4 Nf6 *';
    const game = gameFor(pgn, 'engine-failure');
    await upsertGames([game], db);
    const engine = new FakeEngine(() => {
      throw new Error('engine exploded');
    });

    await expect(
      analyzeGame({ gameId: game.id, engine, db, depth: 5, now: () => 7000 }),
    ).rejects.toThrow('engine exploded');

    expect(await getAnalysis(game.id, db)).toMatchObject({
      status: 'failed',
      error: 'engine exploded',
      analyzedMoves: 0,
      totalMoves: 2,
      depth: 5,
      createdAt: 7000,
      updatedAt: 7000,
    });
    expect((await getGame(game.id, db))?.analysisStatus).toBe('failed');
  });

  it('records a failed analysis for an unparseable PGN', async () => {
    const game = gameFor('[Event "Test"]\n\n1. e4 e5 2. Ke3 *', 'broken-pgn');
    await upsertGames([game], db);
    const engine = new FakeEngine();

    await expect(analyzeGame({ gameId: game.id, engine, db, now: () => 8000 })).rejects.toThrow();

    const analysis = await getAnalysis(game.id, db);
    expect(analysis).toMatchObject({
      status: 'failed',
      totalMoves: 0,
      analyzedMoves: 0,
      createdAt: 8000,
      updatedAt: 8000,
    });
    expect(analysis?.error).toMatch(/Invalid move/);
    expect((await getGame(game.id, db))?.analysisStatus).toBe('failed');
    expect(engine.calls).toEqual([]);
  });

  it('completes a zero-move game without calling the engine', async () => {
    const game = gameFor('[Result "*"]\n\n*', 'empty-game');
    await upsertGames([game], db);
    const engine = new FakeEngine();

    const result = await analyzeGame({
      gameId: game.id,
      engine,
      db,
      depth: 10,
      now: () => 9000,
    });

    expect(result.moves).toEqual([]);
    expect(result.analysis).toMatchObject({
      status: 'done',
      totalMoves: 0,
      analyzedMoves: 0,
      accuracy: null,
      averageCpLoss: null,
      counts: {
        brilliant: 0,
        great: 0,
        tricky: 0,
        best: 0,
        excellent: 0,
        good: 0,
        book: 0,
        inaccuracy: 0,
        mistake: 0,
        miss: 0,
        blunder: 0,
      },
      completedAt: 9000,
    });
    expect(engine.calls).toEqual([]);
    expect((await getGame(game.id, db))?.analysisStatus).toBe('done');
  });

  it('generates review puzzles from the user mistakes after completing analysis', async () => {
    const pgn = '[Event "Test"]\n\n1. e4 e5 2. Qh5 Nc6 *';
    const game = gameFor(pgn, 'puzzle-source');
    await upsertGames([game], db);
    const engine = makeEngineForPgn(pgn, [
      { score: { type: 'cp', value: 20 }, bestMove: 'e2e4', pv: ['e2e4'], depth: 0 },
      { score: { type: 'cp', value: 20 }, bestMove: 'e7e5', pv: ['e7e5'], depth: 0 },
      { score: { type: 'cp', value: 20 }, bestMove: 'g1f3', pv: ['g1f3', 'b8c6'], depth: 0 },
      { score: { type: 'cp', value: 600 }, bestMove: 'b8c6', pv: ['b8c6'], depth: 0 },
      { score: { type: 'cp', value: -600 }, bestMove: null, pv: [], depth: 0 },
    ]);

    const result = await analyzeGame({
      gameId: game.id,
      engine,
      db,
      depth: 8,
      now: () => 4000,
    });
    expect(result.moves[2]?.classification).toBe('blunder');

    const puzzles = await db.puzzles.where('gameId').equals(game.id).toArray();
    expect(puzzles).toHaveLength(1);
    expect(puzzles[0]).toMatchObject({
      id: `${game.id}:3`,
      ply: 3,
      sideToMove: 'w',
      playedMove: 'd1h5',
      playedMoveSan: 'Qh5',
      bestMove: 'g1f3',
      bestMoveSan: 'Nf3',
      bestLine: ['g1f3', 'b8c6'],
      theme: 'positional',
      dueAt: 4000,
    });

    await db.puzzles.clear();
    await analyzeGame({ gameId: game.id, engine, db, depth: 8, now: () => 5000 });
    expect(await db.puzzles.where('gameId').equals(game.id).count()).toBe(1);
  });

  it('rejects missing games and invalid depths', async () => {
    const engine = new FakeEngine();
    await expect(analyzeGame({ gameId: 'missing-game', engine, db })).rejects.toThrow(
      'Game not found: missing-game',
    );

    const game = gameFor('[Event "Test"]\n\n1. e4 *', 'invalid-depth');
    await upsertGames([game], db);
    await expect(analyzeGame({ gameId: game.id, engine, db, depth: 0 })).rejects.toThrow(
      'Analysis depth must be a positive integer.',
    );
    expect(engine.calls).toEqual([]);
  });
});
