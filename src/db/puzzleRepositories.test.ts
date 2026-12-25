import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ChessShinpoDB } from './database';
import { saveAnalysis, saveMoveEvals } from './analysisRepositories';
import { upsertGames } from './repositories';
import {
  clearPuzzlesForGame,
  getPuzzle,
  getPuzzlesByTheme,
  listDuePuzzles,
  listPuzzles,
  listReviewEvents,
  recordPuzzleReview,
  syncPuzzlesForGame,
  syncPuzzlesFromAnalyses,
} from './puzzleRepositories';
import {
  makeAnalysis,
  makeGame,
  makeMove,
  makePuzzle,
  START_FEN,
} from '../test/fixtures/puzzles';

const NOW = 50_000;

let db: ChessShinpoDB;

function blunderMove(gameId: string) {
  return makeMove({
    gameId,
    ply: 9,
    moveNumber: 5,
    uci: 'c2c4',
    san: 'c4',
    from: 'c2',
    to: 'c4',
    bestMove: 'd2d4',
    bestMoveSan: 'd4',
    bestLine: ['d2d4', 'd7d5'],
    classification: 'blunder',
    tags: ['missed_capture'],
    winPercentDrop: 42,
    cpLoss: 440,
  });
}

beforeEach(() => {
  db = new ChessShinpoDB(`chess-shinpo-puzzle-repo-${Math.random().toString(36).slice(2)}`);
});

afterEach(async () => {
  await db.delete();
});

describe('puzzle generation repository', () => {
  it('requires a stored game and a completed analysis', async () => {
    expect(await syncPuzzlesForGame('missing', db, NOW)).toEqual([]);

    const game = makeGame();
    await upsertGames([game], db);
    expect(await syncPuzzlesForGame(game.id, db, NOW)).toEqual([]);

    await saveAnalysis(makeAnalysis({ gameId: game.id, status: 'running' }), db);
    expect(await syncPuzzlesForGame(game.id, db, NOW)).toEqual([]);
  });

  it('creates puzzles for the user mistakes and removes stale rows', async () => {
    const game = makeGame();
    await upsertGames([game], db);
    await saveAnalysis(makeAnalysis({ gameId: game.id }), db);
    await saveMoveEvals(
      [
        blunderMove(game.id),
        makeMove({
          gameId: game.id,
          ply: 10,
          moveNumber: 5,
          color: 'b',
          uci: 'd7d5',
          san: 'd5',
          bestMove: 'd7d5',
          classification: 'blunder',
        }),
      ],
      db,
    );
    await db.puzzles.put(
      makePuzzle({ id: `${game.id}:999`, gameId: game.id, fen: START_FEN, bestMove: 'h2h3' }),
    );

    const built = await syncPuzzlesForGame(game.id, db, NOW);
    expect(built).toHaveLength(1);
    expect(built[0]).toMatchObject({
      id: `${game.id}:9`,
      gameId: game.id,
      fen: START_FEN,
      bestMove: 'd2d4',
      playedMove: 'c2c4',
      theme: 'missed_capture',
      dueAt: NOW,
    });
    expect(await getPuzzle(`${game.id}:999`, db)).toBeNull();
    expect(await listPuzzles(db)).toHaveLength(1);

    const next = await syncPuzzlesForGame(game.id, db, NOW + 100);
    expect(next).toHaveLength(1);
    expect(next[0]).toMatchObject({ id: `${game.id}:9`, createdAt: NOW });
  });

  it('preserves review scheduling when regenerating a game', async () => {
    const game = makeGame();
    await upsertGames([game], db);
    await saveAnalysis(makeAnalysis({ gameId: game.id }), db);
    await saveMoveEvals([blunderMove(game.id)], db);
    const [created] = await syncPuzzlesForGame(game.id, db, NOW);
    if (!created) throw new Error('missing puzzle');

    const reviewed = await recordPuzzleReview(created.id, 'solved', NOW + 1000, db);
    expect(reviewed).toMatchObject({ timesSolved: 1, lastResult: 'solved' });
    const resynced = await syncPuzzlesForGame(game.id, db, NOW + 2000);
    expect(resynced[0]).toMatchObject({
      id: created.id,
      timesSolved: 1,
      lastResult: 'solved',
      lastReviewedAt: NOW + 1000,
      dueAt: reviewed?.dueAt,
    });
  });

  it('syncs every completed analysis in the library', async () => {
    const doneGame = makeGame();
    const failedGame = makeGame({
      uuid: 'game-failed',
      url: 'https://www.chess.com/game/live/2002',
    });
    await upsertGames([doneGame, failedGame], db);
    await saveAnalysis(makeAnalysis({ gameId: doneGame.id }), db);
    await saveAnalysis(makeAnalysis({ gameId: failedGame.id, status: 'failed' }), db);
    await saveMoveEvals(
      [blunderMove(doneGame.id), blunderMove(failedGame.id)],
      db,
    );

    expect(await syncPuzzlesFromAnalyses(db, NOW)).toBe(1);
    expect(await listPuzzles(db)).toHaveLength(1);
    expect((await listPuzzles(db))[0]?.gameId).toBe(doneGame.id);

    await clearPuzzlesForGame(doneGame.id, db);
    expect(await listPuzzles(db)).toHaveLength(0);
  });
});

describe('puzzle review repository', () => {
  it('records reviews and appends ordered events', async () => {
    await db.puzzles.put(makePuzzle());
    expect(await recordPuzzleReview('missing', 'solved', NOW, db)).toBeNull();
    expect(await listReviewEvents(db)).toEqual([]);

    const first = await recordPuzzleReview('game-1:9', 'solved', NOW, db);
    expect(first).toMatchObject({
      timesSolved: 1,
      timesFailed: 0,
      lastResult: 'solved',
      dueAt: NOW + 24 * 60 * 60 * 1000,
    });

    const second = await recordPuzzleReview('game-1:9', 'failed', NOW + 5000, db);
    expect(second).toMatchObject({
      timesSolved: 1,
      timesFailed: 1,
      lapses: 1,
      lastResult: 'failed',
      dueAt: NOW + 5000 + 10 * 60 * 1000,
    });

    const events = await listReviewEvents(db);
    expect(events.map((event) => event.result)).toEqual(['failed', 'solved']);
    expect(events[0]).toMatchObject({
      puzzleId: 'game-1:9',
      gameId: 'game-1',
      theme: 'missed_capture',
      reviewedAt: NOW + 5000,
    });
  });

  it('lists puzzles filtered by theme and due time', async () => {
    await db.puzzles.bulkPut([
      makePuzzle({
        id: 'a',
        theme: 'missed_capture',
        themes: ['missed_capture'],
        dueAt: NOW - 100,
        winPercentDrop: 10,
      }),
      makePuzzle({
        id: 'b',
        theme: 'missed_capture',
        themes: ['missed_capture'],
        dueAt: NOW - 100,
        winPercentDrop: 40,
      }),
      makePuzzle({ id: 'c', theme: 'positional', themes: ['positional'], dueAt: NOW - 50 }),
      makePuzzle({
        id: 'd',
        theme: 'missed_capture',
        themes: ['missed_capture'],
        dueAt: NOW + 50,
      }),
    ]);

    expect((await listPuzzles(db)).map((p) => p.id)).toEqual(['b', 'a', 'c', 'd']);
    expect((await getPuzzlesByTheme('missed_capture', db)).map((p) => p.id).sort()).toEqual([
      'a',
      'b',
      'd',
    ]);
    expect((await listDuePuzzles(NOW, undefined, db)).map((p) => p.id)).toEqual(['b', 'a', 'c']);
    expect((await listDuePuzzles(NOW, 'missed_capture', db)).map((p) => p.id)).toEqual([
      'b',
      'a',
    ]);
  });
});
