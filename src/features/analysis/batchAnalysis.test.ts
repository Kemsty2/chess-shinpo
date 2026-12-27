import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ChessShinpoDB, type AnalysisEntity, type GameEntity } from '../../db/database';
import { getAnalysis } from '../../db/analysisRepositories';
import { getGame, upsertGames } from '../../db/repositories';
import { USERNAME, makeRecord } from '../../test/fixtures/chesscom';
import { FakeEngine, NEUTRAL_EVALUATION } from '../../test/fixtures/analysis';
import { mapChesscomGame } from '../import/gameMapper';
import {
  analyzeGameBatch,
  type BatchAnalysisProgress,
  type BatchAnalysisResult,
} from './batchAnalysis';
import { DEFAULT_CLASSIFICATION_THRESHOLDS } from './types';

let db: ChessShinpoDB;

const PAWN_PGN = '[Event "Test"]\n\n1. e4 e5 *';
const D4_PGN = '[Event "Test"]\n\n1. d4 *';
const FOUR_PLY_PGN = '[Event "Test"]\n\n1. e4 e5 2. Nf3 Nc6 *';

function gameFor(pgn: string, id: string, endTime = 1000): GameEntity {
  const mapped = mapChesscomGame(
    makeRecord({
      uuid: id,
      url: `https://www.chess.com/game/live/${encodeURIComponent(id)}`,
      pgn,
      end_time: endTime,
    }),
    USERNAME,
    1000,
  );
  if (!mapped) throw new Error('fixture did not map');
  return mapped;
}

function neutralEngine(): FakeEngine {
  return new FakeEngine(() => NEUTRAL_EVALUATION);
}

beforeEach(() => {
  db = new ChessShinpoDB(`chess-shinpo-batch-test-${Math.random().toString(36).slice(2)}`);
});

afterEach(async () => {
  await db.delete();
});

describe('analyzeGameBatch', () => {
  it('analyzes selected games in order, persists results and reports progress', async () => {
    const first = gameFor(PAWN_PGN, 'batch-first', 1000);
    const second = gameFor(D4_PGN, 'batch-second', 2000);
    await upsertGames([first, second], db);
    const engine = neutralEngine();
    const events: BatchAnalysisProgress[] = [];

    const result = await analyzeGameBatch({
      gameIds: [first.id, second.id],
      engine,
      depth: 12,
      db,
      now: () => 5000,
      onProgress: (progress) => events.push(progress),
    });

    expect(result).toMatchObject({
      total: 2,
      depth: 12,
      analyzed: 2,
      skipped: 0,
      failed: 0,
      cancelled: 0,
      notStarted: 0,
      interrupted: false,
    });
    expect(result.results).toEqual([
      { gameId: first.id, status: 'analyzed', error: null },
      { gameId: second.id, status: 'analyzed', error: null },
    ]);
    expect(events[0]).toMatchObject({ total: 2, depth: 12, processed: 0, currentGameId: null });
    expect(
      events.some(
        (event) =>
          event.currentGameId === first.id &&
          event.currentCompletedMoves >= 1 &&
          event.currentTotalMoves === 2,
      ),
    ).toBe(true);
    expect(
      events.some(
        (event) => event.currentGameId === second.id && event.currentCompletedMoves === 1,
      ),
    ).toBe(true);
    expect(events.at(-1)).toMatchObject({
      processed: 2,
      currentGameId: null,
      currentIndex: null,
      currentCompletedMoves: 0,
      currentTotalMoves: 0,
    });

    expect(await getAnalysis(first.id, db)).toMatchObject({ status: 'done', depth: 12 });
    expect(await getAnalysis(second.id, db)).toMatchObject({ status: 'done', depth: 12 });
    expect((await getGame(first.id, db))?.analysisStatus).toBe('done');
    expect((await getGame(second.id, db))?.analysisStatus).toBe('done');
    // The second game reuses the shared starting-position cache entry from the first.
    expect(engine.calls).toHaveLength(4);

    const secondPass = await analyzeGameBatch({
      gameIds: [first.id, second.id],
      engine,
      depth: 12,
      db,
    });
    expect(secondPass).toMatchObject({
      total: 2,
      analyzed: 0,
      skipped: 2,
      failed: 0,
      cancelled: 0,
      notStarted: 0,
      interrupted: false,
    });
    expect(secondPass.results.map((item) => item.status)).toEqual(['skipped', 'skipped']);
    expect(engine.calls).toHaveLength(4);
  });

  it('runs games concurrently with an engine pool and reports both active', async () => {
    const first = gameFor(PAWN_PGN, 'batch-parallel-first', 1000);
    const second = gameFor(D4_PGN, 'batch-parallel-second', 2000);
    await upsertGames([first, second], db);
    let started = 0;
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const makeEngine = () =>
      new FakeEngine(async (request) => {
        started += 1;
        if (started >= 2) release();
        let timer: ReturnType<typeof setTimeout> | undefined;
        try {
          await Promise.race([
            gate,
            new Promise<never>((_resolve, reject) => {
              timer = setTimeout(() => reject(new Error('engines did not start together')), 1000);
            }),
          ]);
        } finally {
          if (timer !== undefined) clearTimeout(timer);
        }
        return { ...NEUTRAL_EVALUATION, depth: request.depth };
      });
    const engines = [makeEngine(), makeEngine()];
    const events: BatchAnalysisProgress[] = [];

    const result = await analyzeGameBatch({
      gameIds: [first.id, second.id],
      engines,
      concurrency: 2,
      depth: 12,
      db,
      onProgress: (progress) => events.push(progress),
    });

    expect(result).toMatchObject({
      analyzed: 2,
      skipped: 0,
      failed: 0,
      cancelled: 0,
      notStarted: 0,
      interrupted: false,
    });
    expect(result.results.map((item) => item.gameId)).toEqual([first.id, second.id]);
    expect(events.some((event) => event.active.length === 2)).toBe(true);
    expect(engines[0]?.calls.length).toBeGreaterThan(0);
    expect(engines[1]?.calls.length).toBeGreaterThan(0);
  });

  it('cancels all in-flight games in a parallel batch and leaves the rest not started', async () => {
    const first = gameFor(PAWN_PGN, 'batch-parallel-cancel-first', 1000);
    const second = gameFor(PAWN_PGN, 'batch-parallel-cancel-second', 2000);
    const third = gameFor(D4_PGN, 'batch-parallel-cancel-third', 3000);
    await upsertGames([first, second, third], db);
    const controller = new AbortController();
    const makeEngine = () =>
      new FakeEngine(
        (request) =>
          new Promise<never>((_resolve, reject) => {
            const abort = () =>
              reject(new DOMException('The operation was aborted.', 'AbortError'));
            if (request.signal?.aborted) abort();
            else request.signal?.addEventListener('abort', abort, { once: true });
          }),
      );

    const result = await analyzeGameBatch({
      gameIds: [first.id, second.id, third.id],
      engines: [makeEngine(), makeEngine()],
      concurrency: 2,
      depth: 12,
      db,
      signal: controller.signal,
      onProgress: (progress) => {
        if (progress.active.length === 2) controller.abort();
      },
    });

    expect(result).toMatchObject({
      total: 3,
      analyzed: 0,
      skipped: 0,
      failed: 0,
      cancelled: 2,
      notStarted: 1,
      interrupted: true,
    });
    const cancelledIds = result.results
      .filter((item) => item.status === 'cancelled')
      .map((item) => item.gameId);
    expect(cancelledIds).toEqual([first.id, second.id]);
    expect(await getAnalysis(third.id, db)).toBeNull();
  });

  it('continues after a game fails and records the failure', async () => {
    const goodFirst = gameFor(PAWN_PGN, 'batch-good-first', 1000);
    const broken: GameEntity = {
      ...gameFor(PAWN_PGN, 'batch-broken', 2000),
      pgn: '',
    };
    const goodLast = gameFor(D4_PGN, 'batch-good-last', 3000);
    await upsertGames([goodFirst, broken, goodLast], db);
    const engine = neutralEngine();

    const result = await analyzeGameBatch({
      gameIds: [goodFirst.id, broken.id, goodLast.id],
      engine,
      depth: 10,
      db,
    });

    expect(result).toMatchObject({
      total: 3,
      analyzed: 2,
      skipped: 0,
      failed: 1,
      cancelled: 0,
      notStarted: 0,
      interrupted: false,
    });
    expect(result.results).toEqual([
      { gameId: goodFirst.id, status: 'analyzed', error: null },
      { gameId: broken.id, status: 'failed', error: 'PGN is empty.' },
      { gameId: goodLast.id, status: 'analyzed', error: null },
    ]);
    expect(await getAnalysis(broken.id, db)).toMatchObject({
      status: 'failed',
      error: 'PGN is empty.',
    });
    expect(await getAnalysis(goodLast.id, db)).toMatchObject({ status: 'done' });
    expect(engine.calls).toHaveLength(4);
  });

  it('re-runs games analyzed at a different depth, thresholds, or when forced', async () => {
    const game = gameFor(PAWN_PGN, 'batch-depth', 1000);
    await upsertGames([game], db);
    const engine = neutralEngine();

    const quick = await analyzeGameBatch({ gameIds: [game.id], engine, depth: 12, db });
    expect(quick.analyzed).toBe(1);
    expect(engine.calls).toHaveLength(3);

    const deep = await analyzeGameBatch({ gameIds: [game.id], engine, depth: 18, db });
    expect(deep).toMatchObject({ analyzed: 1, skipped: 0 });
    expect(await getAnalysis(game.id, db)).toMatchObject({ depth: 18, status: 'done' });
    expect(engine.calls).toHaveLength(6);

    const customThresholds = { excellent: 2, inaccuracy: 5, mistake: 15, miss: 20, blunder: 25 };
    const reclassified = await analyzeGameBatch({
      gameIds: [game.id],
      engine,
      depth: 18,
      thresholds: customThresholds,
      db,
    });
    expect(reclassified).toMatchObject({ analyzed: 1, skipped: 0 });
    expect((await getAnalysis(game.id, db))?.thresholds).toEqual(customThresholds);
    expect(engine.calls).toHaveLength(6);

    const skipped = await analyzeGameBatch({
      gameIds: [game.id],
      engine,
      depth: 18,
      thresholds: customThresholds,
      db,
    });
    expect(skipped).toMatchObject({ analyzed: 0, skipped: 1 });

    const forced = await analyzeGameBatch({
      gameIds: [game.id],
      engine,
      depth: 18,
      thresholds: customThresholds,
      db,
      force: true,
      now: () => 99_000,
    });
    expect(forced).toMatchObject({ analyzed: 1, skipped: 0 });
    expect((await getAnalysis(game.id, db))?.updatedAt).toBe(99_000);
    expect(engine.calls).toHaveLength(6);
    expect(DEFAULT_CLASSIFICATION_THRESHOLDS).toEqual({
      excellent: 2,
      inaccuracy: 10,
      mistake: 20,
      miss: 25,
      blunder: 30,
    });
  });

  it('stops on abort, marks the current game cancelled, and resumes remaining games', async () => {
    const first = gameFor(PAWN_PGN, 'batch-cancel-first', 1000);
    const second = gameFor(FOUR_PLY_PGN, 'batch-cancel-second', 2000);
    const third = gameFor(D4_PGN, 'batch-cancel-third', 3000);
    await upsertGames([first, second, third], db);
    const engine = neutralEngine();
    const controller = new AbortController();

    const stopped = await analyzeGameBatch({
      gameIds: [first.id, second.id, third.id],
      engine,
      depth: 8,
      db,
      signal: controller.signal,
      onProgress: (progress) => {
        if (progress.currentGameId === second.id && progress.currentCompletedMoves === 1) {
          controller.abort();
        }
      },
    });

    expect(stopped).toMatchObject({
      total: 3,
      analyzed: 1,
      skipped: 0,
      failed: 0,
      cancelled: 1,
      notStarted: 1,
      interrupted: true,
    });
    expect(stopped.results).toEqual([
      { gameId: first.id, status: 'analyzed', error: null },
      { gameId: second.id, status: 'cancelled', error: null },
    ]);
    expect(await getAnalysis(first.id, db)).toMatchObject({ status: 'done' });
    expect(await getAnalysis(second.id, db)).toMatchObject({
      status: 'cancelled',
      analyzedMoves: 1,
      totalMoves: 4,
    });
    expect(await getAnalysis(third.id, db)).toBeNull();
    expect(engine.calls).toHaveLength(3);

    const resumed = await analyzeGameBatch({
      gameIds: [second.id, third.id],
      engine,
      depth: 8,
      db,
    });
    expect(resumed).toMatchObject({
      analyzed: 2,
      skipped: 0,
      failed: 0,
      cancelled: 0,
      notStarted: 0,
      interrupted: false,
    });
    expect(await getAnalysis(second.id, db)).toMatchObject({
      status: 'done',
      analyzedMoves: 4,
      totalMoves: 4,
    });
    expect(await getAnalysis(third.id, db)).toMatchObject({ status: 'done' });
    expect(engine.calls).toHaveLength(6);
  });

  it('re-analyzes a game whose done analysis has missing or mismatched move rows', async () => {
    const game = gameFor(PAWN_PGN, 'batch-repair', 1000);
    await upsertGames([game], db);
    const engine = neutralEngine();

    await analyzeGameBatch({ gameIds: [game.id], engine, depth: 12, db });
    await db.moveEvals.where('gameId').equals(game.id).delete();

    const afterDelete = await analyzeGameBatch({
      gameIds: [game.id],
      engine,
      depth: 12,
      db,
    });
    expect(afterDelete).toMatchObject({ analyzed: 1, skipped: 0 });
    expect(await db.moveEvals.where('gameId').equals(game.id).count()).toBe(2);

    await db.moveEvals.update([game.id, 1], { san: 'd4', uci: 'd2d4' });
    const afterMismatch = await analyzeGameBatch({
      gameIds: [game.id],
      engine,
      depth: 12,
      db,
    });
    expect(afterMismatch).toMatchObject({ analyzed: 1, skipped: 0 });
    const repaired = await db.moveEvals.get([game.id, 1]);
    expect(repaired).toMatchObject({ san: 'e4', uci: 'e2e4' });
  });

  it('records per-game metadata read failures and continues with later games', async () => {
    const first = gameFor(PAWN_PGN, 'batch-read-fail', 1000);
    const second = gameFor(D4_PGN, 'batch-read-ok', 2000);
    await upsertGames([first, second], db);
    const engine = neutralEngine();
    const getSpy = vi.spyOn(db.games, 'get');
    getSpy.mockRejectedValueOnce(new Error('IndexedDB read failed'));

    const result = await analyzeGameBatch({
      gameIds: [first.id, second.id],
      engine,
      depth: 12,
      db,
    });
    getSpy.mockRestore();

    expect(result).toMatchObject({
      total: 2,
      analyzed: 1,
      failed: 1,
      skipped: 0,
      interrupted: false,
    });
    expect(result.results).toEqual([
      { gameId: first.id, status: 'failed', error: 'IndexedDB read failed' },
      { gameId: second.id, status: 'analyzed', error: null },
    ]);
    expect(await getAnalysis(second.id, db)).toMatchObject({ status: 'done' });
  });

  it('stops without marking a game cancelled when abort lands during metadata reads', async () => {
    const game = gameFor(PAWN_PGN, 'batch-abort-metadata', 1000);
    await upsertGames([game], db);
    const engine = neutralEngine();
    const controller = new AbortController();
    const originalGetAnalysis = db.analyses.get.bind(db.analyses) as (
      key: string,
    ) => Promise<AnalysisEntity | undefined>;
    const getSpy = vi.spyOn(db.analyses, 'get') as unknown as {
      mockImplementationOnce: (
        implementation: (key: string) => Promise<AnalysisEntity | undefined>,
      ) => void;
    };
    getSpy.mockImplementationOnce(async (key) => {
      const value = await originalGetAnalysis(key);
      controller.abort();
      return value;
    });

    const result = await analyzeGameBatch({
      gameIds: [game.id],
      engine,
      depth: 12,
      db,
      signal: controller.signal,
    });

    expect(result).toMatchObject({
      total: 1,
      analyzed: 0,
      skipped: 0,
      failed: 0,
      cancelled: 0,
      notStarted: 1,
      interrupted: true,
    });
    expect(result.results).toEqual([]);
    expect(engine.calls).toEqual([]);
    expect(await getAnalysis(game.id, db)).toBeNull();
  });

  it('returns an interrupted result for a pre-aborted signal without analyzing', async () => {
    const game = gameFor(PAWN_PGN, 'batch-pre-aborted', 1000);
    await upsertGames([game], db);
    const engine = neutralEngine();
    const controller = new AbortController();
    controller.abort();
    const events: BatchAnalysisProgress[] = [];

    const result = await analyzeGameBatch({
      gameIds: [game.id],
      engine,
      depth: 8,
      db,
      signal: controller.signal,
      onProgress: (progress) => events.push(progress),
    });

    expect(result).toMatchObject({
      total: 1,
      analyzed: 0,
      skipped: 0,
      failed: 0,
      cancelled: 0,
      notStarted: 1,
      interrupted: true,
    });
    expect(result.results).toEqual([]);
    expect(engine.calls).toEqual([]);
    expect(await getAnalysis(game.id, db)).toBeNull();
    expect(events[0]).toMatchObject({ processed: 0, currentGameId: null });
  });

  it('deduplicates ids, reports missing games, and validates depth and empty lists', async () => {
    const game = gameFor(FOUR_PLY_PGN, 'batch-dedupe', 1000);
    await upsertGames([game], db);
    const engine = neutralEngine();

    const result = await analyzeGameBatch({
      gameIds: [game.id, game.id, 'missing-game'],
      engine,
      depth: 12,
      db,
    });
    expect(result).toMatchObject({
      total: 2,
      analyzed: 1,
      skipped: 0,
      failed: 1,
      cancelled: 0,
      notStarted: 0,
      interrupted: false,
    });
    expect(result.results).toEqual([
      { gameId: game.id, status: 'analyzed', error: null },
      { gameId: 'missing-game', status: 'failed', error: 'Game not found in your library.' },
    ]);

    const empty = await analyzeGameBatch({ gameIds: [], engine, depth: 12, db });
    expect(empty).toMatchObject({
      total: 0,
      results: [],
      analyzed: 0,
      skipped: 0,
      failed: 0,
      cancelled: 0,
      notStarted: 0,
      interrupted: false,
    });
    await expect(analyzeGameBatch({ gameIds: [game.id], engine, depth: 0, db })).rejects.toThrow(
      'Analysis depth must be a positive integer.',
    );
    await expect(analyzeGameBatch({ gameIds: [game.id], engine, depth: 1.5, db })).rejects.toThrow(
      'Analysis depth must be a positive integer.',
    );
  });

  it('ignores progress observer errors', async () => {
    const game = gameFor(PAWN_PGN, 'batch-observer', 1000);
    await upsertGames([game], db);
    const engine = neutralEngine();

    const result: BatchAnalysisResult = await analyzeGameBatch({
      gameIds: [game.id],
      engine,
      depth: 12,
      db,
      onProgress: () => {
        throw new Error('ui exploded');
      },
    });
    expect(result.analyzed).toBe(1);
    expect((await getAnalysis(game.id, db))?.status).toBe('done');
  });
});
