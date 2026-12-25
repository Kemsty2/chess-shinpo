import { describe, expect, it } from 'vitest';
import {
  makeAnalysis,
  makeGame,
  makeMove,
  makePuzzleEvent,
  START_FEN,
} from '../../test/fixtures/puzzles';
import {
  buildAccuracyTrend,
  buildRecentActivity,
  computeBlunderRateByPhase,
  computeProgressStats,
  computeStreak,
  phaseForMoveNumber,
} from './stats';

const DAY = 24 * 60 * 60 * 1000;
const NOW = 10 * DAY + 60 * 60 * 1000;

describe('computeStreak', () => {
  it('counts consecutive active days ending today or yesterday', () => {
    expect(computeStreak([], NOW)).toBe(0);
    expect(computeStreak([NOW], NOW)).toBe(1);
    expect(computeStreak([NOW - DAY, NOW], NOW)).toBe(2);
    expect(computeStreak([NOW - 2 * DAY, NOW - DAY], NOW)).toBe(2);
    expect(computeStreak([NOW - 2 * DAY, NOW], NOW)).toBe(1);
    expect(computeStreak([NOW - 3 * DAY, NOW - 2 * DAY], NOW)).toBe(0);
    expect(computeStreak([NOW - DAY, NOW - DAY], NOW)).toBe(1);
  });
});

describe('buildAccuracyTrend', () => {
  it('orders completed analyses and maps opponents from games', () => {
    const whiteGame = makeGame();
    const blackGame = makeGame(
      {
        uuid: 'game-black',
        white: { username: 'rival', rating: 1200, result: 'resigned' },
        black: { username: 'alexmorgan', rating: 1200, result: 'win' },
      },
      1000,
    );
    const trend = buildAccuracyTrend(
      [
        makeAnalysis({ gameId: whiteGame.id, completedAt: 3000, accuracy: 70 }),
        makeAnalysis({ gameId: blackGame.id, completedAt: 1000, accuracy: 90 }),
        makeAnalysis({ gameId: 'missing', completedAt: 2000, accuracy: 80 }),
        makeAnalysis({ gameId: 'failed', completedAt: 2500, status: 'failed', accuracy: 50 }),
        makeAnalysis({ gameId: 'no-acc', completedAt: 4000, accuracy: null }),
      ],
      [whiteGame, blackGame],
    );
    expect(trend).toEqual([
      {
        gameId: blackGame.id,
        completedAt: 1000,
        accuracy: 90,
        opponent: 'rival',
        outcome: 'win',
      },
      { gameId: 'missing', completedAt: 2000, accuracy: 80, opponent: null, outcome: null },
      {
        gameId: whiteGame.id,
        completedAt: 3000,
        accuracy: 70,
        opponent: 'danielk',
        outcome: 'loss',
      },
    ]);
  });
});

describe('blunder rate by phase', () => {
  it('groups moves into opening, middlegame and endgame', () => {
    expect(phaseForMoveNumber(1)).toBe('opening');
    expect(phaseForMoveNumber(10)).toBe('opening');
    expect(phaseForMoveNumber(11)).toBe('middlegame');
    expect(phaseForMoveNumber(30)).toBe('middlegame');
    expect(phaseForMoveNumber(31)).toBe('endgame');

    const phases = computeBlunderRateByPhase([
      makeMove({ ply: 9, moveNumber: 5, classification: 'blunder' }),
      makeMove({ ply: 23, moveNumber: 12, classification: 'mistake' }),
      makeMove({ ply: 39, moveNumber: 20, classification: 'blunder' }),
      makeMove({ ply: 69, moveNumber: 35, classification: 'good' }),
    ]);
    expect(phases).toEqual([
      { phase: 'opening', moves: 1, blunders: 1, rate: 100 },
      { phase: 'middlegame', moves: 2, blunders: 1, rate: 50 },
      { phase: 'endgame', moves: 1, blunders: 0, rate: 0 },
    ]);
    expect(computeBlunderRateByPhase([])).toEqual([
      { phase: 'opening', moves: 0, blunders: 0, rate: null },
      { phase: 'middlegame', moves: 0, blunders: 0, rate: null },
      { phase: 'endgame', moves: 0, blunders: 0, rate: null },
    ]);
  });
});

describe('computeProgressStats', () => {
  it('aggregates accuracy, blunder rate, puzzle results and streak', () => {
    const whiteGame = makeGame({ uuid: 'g1', url: 'https://www.chess.com/game/live/g1' }, 1000);
    const blackGame = makeGame(
      {
        uuid: 'g2',
        url: 'https://www.chess.com/game/live/g2',
        white: { username: 'rival', rating: 1200, result: 'resigned' },
        black: { username: 'alexmorgan', rating: 1200, result: 'win' },
      },
      1000,
    );
    const analyses = [
      makeAnalysis({ gameId: 'old', completedAt: NOW - 20 * DAY, accuracy: 20 }),
      makeAnalysis({ gameId: 'g1', completedAt: NOW - 2 * DAY, accuracy: 80 }),
      makeAnalysis({ gameId: 'g2', completedAt: NOW - DAY, accuracy: 90 }),
      makeAnalysis({ gameId: 'failed', status: 'failed', completedAt: null, accuracy: 100 }),
    ];
    const moves = [
      makeMove({ gameId: 'g1', ply: 1, color: 'w', classification: 'good' }),
      makeMove({ gameId: 'g1', ply: 2, color: 'b', classification: 'blunder' }),
      makeMove({ gameId: 'g1', ply: 3, color: 'w', classification: 'blunder' }),
      makeMove({ gameId: 'g2', ply: 1, color: 'w', classification: 'blunder' }),
      makeMove({ gameId: 'g2', ply: 2, color: 'b', classification: 'good' }),
      makeMove({ gameId: 'missing', ply: 1, color: 'w', classification: 'blunder' }),
    ];
    const events = [
      makePuzzleEvent({ id: 1, result: 'solved', reviewedAt: NOW }),
      makePuzzleEvent({ id: 2, result: 'failed', reviewedAt: NOW - DAY }),
      makePuzzleEvent({ id: 3, result: 'solved', reviewedAt: NOW - 2 * DAY }),
    ];
    const stats = computeProgressStats({
      analyses,
      games: [whiteGame, blackGame],
      puzzles: [],
      events,
      moves,
      now: NOW,
    });
    expect(stats.averageAccuracy).toBeCloseTo((20 + 80 + 90) / 3, 5);
    expect(stats.blunderRate).toBeCloseTo(100 / 3, 5);
    expect(stats.puzzlesSolved).toBe(2);
    expect(stats.puzzleAttempts).toBe(3);
    expect(stats.solveRate).toBeCloseTo((2 / 3) * 100, 5);
    expect(stats.streakDays).toBe(3);
  });

  it('returns null rates when there is nothing to measure', () => {
    const stats = computeProgressStats({
      analyses: [makeAnalysis({ status: 'failed', accuracy: null })],
      games: [],
      puzzles: [],
      events: [],
      moves: [],
      now: NOW,
    });
    expect(stats).toEqual({
      averageAccuracy: null,
      blunderRate: null,
      puzzlesSolved: 0,
      puzzleAttempts: 0,
      solveRate: null,
      streakDays: 0,
    });
  });

  it('averages only the last ten completed games', () => {
    const analyses = Array.from({ length: 12 }, (_, index) =>
      makeAnalysis({
        gameId: `g${index}`,
        completedAt: NOW - (12 - index) * DAY,
        accuracy: 50 + index,
      }),
    );
    const stats = computeProgressStats({
      analyses,
      games: [],
      puzzles: [],
      events: [],
      moves: [],
      now: NOW,
    });
    expect(stats.averageAccuracy).toBe(56.5);
  });
});

describe('buildRecentActivity', () => {
  it('merges analyzed games and puzzle reviews, newest first, with a limit', () => {
    const game = makeGame();
    const analyses = [makeAnalysis({ gameId: game.id, completedAt: 3000, accuracy: 88.5 })];
    const events = [
      makePuzzleEvent({ id: 2, result: 'solved', theme: 'missed_capture', reviewedAt: 4000 }),
      makePuzzleEvent({ id: 1, result: 'failed', theme: 'positional', reviewedAt: 2000 }),
    ];
    const activity = buildRecentActivity(analyses, [game], events, 2);
    expect(activity).toEqual([
      {
        id: 'review-2',
        kind: 'review',
        at: 4000,
        title: 'Solved puzzle',
        detail: 'Missed capture',
        href: '/puzzles',
      },
      {
        id: `analysis-${game.id}`,
        kind: 'analysis',
        at: 3000,
        title: 'Analyzed alexmorgan vs. danielk',
        detail: 'Accuracy 88.5%',
        href: `/games/${encodeURIComponent(game.id)}`,
      },
    ]);

    const all = buildRecentActivity(analyses, [game], events);
    expect(all).toHaveLength(3);
    expect(all[2]).toMatchObject({ title: 'Missed puzzle', detail: 'Positional play' });
  });

  it('handles analyses whose game is missing and empty accuracy', () => {
    const activity = buildRecentActivity(
      [makeAnalysis({ gameId: 'gone', completedAt: 500, accuracy: null })],
      [],
      [],
    );
    expect(activity[0]).toMatchObject({
      id: 'analysis-gone',
      title: 'Analyzed game',
      detail: 'Accuracy —',
    });
  });
});

describe('fixture sanity', () => {
  it('keeps the starting FEN available for tests', () => {
    expect(START_FEN).toContain('rnbqkbnr');
  });
});
