import Dexie from 'dexie';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  ChessShinpoDB,
  type AnalysisEntity,
  type GameEntity,
  type MoveEvalEntity,
} from './database';
import {
  clearMoveEvals,
  getAnalysis,
  getCachedEval,
  getMoveEvals,
  putCachedEval,
  saveAnalysis,
  saveMoveEval,
  saveMoveEvals,
  setGameAnalysisStatus,
} from './analysisRepositories';
import { getGame, upsertGames } from './repositories';
import { GAME_LOSS, USERNAME } from '../test/fixtures/chesscom';
import { mapChesscomGame } from '../features/import/gameMapper';

let db: ChessShinpoDB;

function gameFrom(record: Parameters<typeof mapChesscomGame>[0], importedAt = 1000): GameEntity {
  const mapped = mapChesscomGame(record, USERNAME, importedAt);
  if (!mapped) throw new Error('fixture did not map');
  return mapped;
}

function makeAnalysis(overrides: Partial<AnalysisEntity> = {}): AnalysisEntity {
  return {
    gameId: 'game-loss-1',
    depth: 12,
    thresholds: { inaccuracy: 10, mistake: 20, blunder: 30 },
    status: 'done',
    totalMoves: 22,
    analyzedMoves: 22,
    accuracy: 88.5,
    averageCpLoss: 42,
    counts: { best: 10, good: 7, inaccuracy: 2, mistake: 2, blunder: 1 },
    error: null,
    createdAt: 1000,
    updatedAt: 2000,
    completedAt: 2000,
    ...overrides,
  };
}

function makeMove(overrides: Partial<MoveEvalEntity> = {}): MoveEvalEntity {
  return {
    gameId: 'game-loss-1',
    ply: 1,
    moveNumber: 1,
    color: 'w',
    san: 'e4',
    uci: 'e2e4',
    from: 'e2',
    to: 'e4',
    fenBefore: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    fenAfter: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
    evalBefore: { type: 'cp', value: 20 },
    evalAfter: { type: 'cp', value: -20 },
    bestMove: 'e2e4',
    bestMoveSan: 'e4',
    playedBest: true,
    moverWinPercentBefore: 52.6,
    moverWinPercentAfter: 52.6,
    winPercentDrop: 0,
    cpLoss: 0,
    classification: 'best',
    tags: [],
    depth: 12,
    ...overrides,
  };
}

beforeEach(() => {
  db = new ChessShinpoDB(`chess-shinpo-analysis-repo-test-${Math.random().toString(36).slice(2)}`);
});

afterEach(async () => {
  await db.delete();
});

describe('evaluation cache repository', () => {
  it('stores and retrieves evaluations by normalized FEN and depth', async () => {
    const fen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 5 9';
    expect(await getCachedEval(fen, 12, db)).toBeNull();

    await putCachedEval(
      fen,
      12,
      {
        score: { type: 'cp', value: 24 },
        bestMove: 'e2e4',
        pv: ['e2e4', 'e7e5'],
        depth: 11,
      },
      db,
      1234,
    );

    expect(
      await getCachedEval('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 12, db),
    ).toEqual({
      score: { type: 'cp', value: 24 },
      bestMove: 'e2e4',
      pv: ['e2e4', 'e7e5'],
      depth: 11,
    });
    expect(
      await getCachedEval('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 18, db),
    ).toBeNull();
    expect(
      await db.evalCache.get('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1|12'),
    ).toMatchObject({ createdAt: 1234, depth: 12, reachedDepth: 11 });
  });

  it('rejects storing an invalid FEN and returns null when reading one', async () => {
    expect(await getCachedEval('bad fen', 12, db)).toBeNull();
    await expect(
      putCachedEval(
        'bad fen',
        12,
        { score: { type: 'cp', value: 0 }, bestMove: null, pv: [], depth: 12 },
        db,
      ),
    ).rejects.toThrow('Invalid FEN');
  });

  it('prunes the oldest entries when the cache exceeds its limit', async () => {
    const fen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
    const evaluation = {
      score: { type: 'cp' as const, value: 0 },
      bestMove: null,
      pv: [],
      depth: 4,
    };
    await putCachedEval(fen, 12, evaluation, db, 1, 1);
    await putCachedEval(fen, 18, evaluation, db, 2, 1);

    expect(await getCachedEval(fen, 12, db)).toBeNull();
    expect(await getCachedEval(fen, 18, db)).toMatchObject({ score: { type: 'cp', value: 0 } });
    expect(await db.evalCache.count()).toBe(1);
  });
});

describe('analysis repository', () => {
  it('reads and writes analysis rows', async () => {
    expect(await getAnalysis('game-loss-1', db)).toBeNull();

    const analysis = makeAnalysis();
    await saveAnalysis(analysis, db);
    expect(await getAnalysis('game-loss-1', db)).toEqual(analysis);

    const updated = makeAnalysis({ status: 'running', analyzedMoves: 4, updatedAt: 3000 });
    await saveAnalysis(updated, db);
    expect(await getAnalysis('game-loss-1', db)).toEqual(updated);
  });
});

describe('move evaluation repository', () => {
  it('sorts moves by ply and upserts by game + ply', async () => {
    expect(await getMoveEvals('game-loss-1', db)).toEqual([]);

    const move2 = makeMove({ ply: 2, moveNumber: 1, color: 'b', san: 'e5', uci: 'e7e5' });
    const move1 = makeMove();
    await saveMoveEvals([move2, move1], db);
    expect(await getMoveEvals('game-loss-1', db)).toEqual([move1, move2]);

    const corrected = makeMove({
      classification: 'mistake',
      tags: ['missed_capture'],
      cpLoss: 300,
    });
    await saveMoveEval(corrected, db);
    expect(await getMoveEvals('game-loss-1', db)).toEqual([corrected, move2]);
  });

  it('clears moves for one game only', async () => {
    await saveMoveEvals([makeMove(), makeMove({ gameId: 'other-game', ply: 1 })], db);
    await clearMoveEvals('game-loss-1', db);
    expect(await getMoveEvals('game-loss-1', db)).toEqual([]);
    expect(await getMoveEvals('other-game', db)).toHaveLength(1);
  });
});

describe('setGameAnalysisStatus', () => {
  it('updates the game analysis status and ignores missing games', async () => {
    const game = gameFrom(GAME_LOSS);
    await upsertGames([game], db);

    await setGameAnalysisStatus(game.id, 'done', db);
    expect((await getGame(game.id, db))?.analysisStatus).toBe('done');

    await setGameAnalysisStatus(game.id, 'failed', db);
    expect((await getGame(game.id, db))?.analysisStatus).toBe('failed');

    await expect(setGameAnalysisStatus('missing-game', 'done', db)).resolves.toBeUndefined();
  });

  it('preserves an existing analysis status when games are re-synced (upserted)', async () => {
    const game = gameFrom(GAME_LOSS);
    await upsertGames([game], db);
    await setGameAnalysisStatus(game.id, 'done', db);

    const resynced = gameFrom(GAME_LOSS, 2000);
    expect(resynced.analysisStatus).toBe('pending');
    await upsertGames([resynced], db);

    const stored = await getGame(game.id, db);
    expect(stored?.analysisStatus).toBe('done');
    expect(stored?.importedAt).toBe(2000);
  });
});

describe('schema migration', () => {
  it('upgrades a version 1 database without losing games', async () => {
    const name = `chess-shinpo-legacy-test-${Math.random().toString(36).slice(2)}`;
    const legacy = new Dexie(name);
    legacy.version(1).stores({
      games: 'id, username, endTime, timeClass, userOutcome, [username+endTime]',
      profile: 'id',
      syncMonths: 'url, username',
    });
    const game = gameFrom(GAME_LOSS);
    await legacy.table('games').put(game);
    legacy.close();

    const upgraded = new ChessShinpoDB(name);
    try {
      expect(await getGame(game.id, upgraded)).toEqual(game);
      expect(await getAnalysis(game.id, upgraded)).toBeNull();
      expect(await getMoveEvals(game.id, upgraded)).toEqual([]);
      await saveAnalysis(makeAnalysis({ gameId: game.id }), upgraded);
      expect((await getAnalysis(game.id, upgraded))?.gameId).toBe(game.id);
    } finally {
      await upgraded.delete();
    }
  });
});
