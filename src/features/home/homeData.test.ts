import { describe, expect, it } from 'vitest';
import { GAME_DRAW, GAME_LOSS, GAME_WIN } from '../../test/fixtures/chesscom';
import {
  makeAnalysis,
  makeGame,
  makeMove,
  makePuzzle,
  makePuzzleEvent,
} from '../../test/fixtures/puzzles';
import {
  buildHomePracticeStats,
  buildLastGameInsight,
  buildRecentGames,
  formatAccuracy,
  formatAccuracyDelta,
  formatMistakeSummary,
  pickDailyPuzzle,
} from './homeData';

const NOW = Date.UTC(2026, 11, 25, 12, 0, 0);

const older = makeGame(GAME_WIN, 1000);
const latest = makeGame(GAME_DRAW, 1001);
const oldest = makeGame(GAME_LOSS, 1002);

describe('buildRecentGames', () => {
  it('sorts newest first, attaches analyses and limits the list', () => {
    const analyses = [
      makeAnalysis({ gameId: older.id, accuracy: 78, completedAt: 2000, updatedAt: 2000 }),
      makeAnalysis({
        gameId: latest.id,
        accuracy: 84.5,
        completedAt: 3000,
        updatedAt: 3000,
        counts: {
          brilliant: 0,
          great: 0,
          tricky: 0,
          best: 20,
          excellent: 0,
          good: 5,
          book: 0,
          inaccuracy: 1,
          mistake: 1,
          miss: 0,
          blunder: 1,
        },
      }),
      makeAnalysis({
        gameId: oldest.id,
        status: 'failed',
        accuracy: 99,
        completedAt: null,
        updatedAt: 1500,
      }),
    ];

    const recent = buildRecentGames([older, latest, oldest], analyses);
    expect(recent.map((item) => item.game.id)).toEqual([latest.id, older.id, oldest.id]);
    expect(recent[0]).toMatchObject({ analyzed: true, accuracy: 84.5 });
    expect(recent[1]).toMatchObject({ analyzed: true, accuracy: 78 });
    expect(recent[2]).toMatchObject({ analyzed: false, accuracy: null });

    const limited = buildRecentGames([older, latest, oldest], analyses, 2);
    expect(limited).toHaveLength(2);
    expect(limited[0]?.game.id).toBe(latest.id);
  });

  it('returns an empty list when there are no games', () => {
    expect(buildRecentGames([], [])).toEqual([]);
  });
});

describe('buildLastGameInsight', () => {
  const baseAnalyses = [
    makeAnalysis({ gameId: older.id, accuracy: 78, completedAt: 2000, updatedAt: 2000 }),
    makeAnalysis({
      gameId: latest.id,
      accuracy: 84.5,
      completedAt: 3000,
      updatedAt: 3000,
      counts: {
        brilliant: 0,
        great: 0,
        tricky: 0,
        best: 20,
        excellent: 0,
        good: 5,
        book: 0,
        inaccuracy: 1,
        mistake: 1,
        miss: 0,
        blunder: 1,
      },
    }),
  ];

  it('summarizes the last analyzed game with a delta and sparkline', () => {
    const recent = buildRecentGames([older, latest], baseAnalyses);
    const insight = buildLastGameInsight(recent[0] ?? null, baseAnalyses, [older, latest]);

    expect(insight).not.toBeNull();
    expect(insight?.game.id).toBe(latest.id);
    expect(insight?.accuracy).toBe(84.5);
    expect(insight?.accuracyDelta).toBeCloseTo(6.5);
    expect(insight?.mistakeSummary).toBe('1 inaccuracy · 1 mistake · 0 misses · 1 blunder');
    expect(insight?.sparkline.map((point) => point.accuracy)).toEqual([78, 84.5]);
  });

  it('omits the delta for the first analyzed game and limits sparkline points', () => {
    const onlyLatest = baseAnalyses.filter((analysis) => analysis.gameId === latest.id);
    const recent = buildRecentGames([latest], onlyLatest);
    const firstInsight = buildLastGameInsight(recent[0] ?? null, onlyLatest, [latest]);
    expect(firstInsight?.accuracyDelta).toBeNull();

    const manyGames = Array.from({ length: 10 }, (_, index) => {
      const game = makeGame({ ...GAME_WIN, uuid: `g-${index}`, end_time: 1000 + index });
      return game;
    });
    const manyAnalyses = manyGames.map((game, index) =>
      makeAnalysis({
        gameId: game.id,
        accuracy: 60 + index,
        completedAt: 1000 + index,
        updatedAt: 1000 + index,
      }),
    );
    const recentMany = buildRecentGames(manyGames, manyAnalyses, 10);
    const insightMany = buildLastGameInsight(recentMany[0] ?? null, manyAnalyses, manyGames);
    expect(insightMany?.sparkline).toHaveLength(8);
    expect(insightMany?.sparkline[7]?.accuracy).toBe(69);
  });

  it('handles an unanalyzed last game while keeping historical sparkline points', () => {
    const historical = [
      makeAnalysis({ gameId: older.id, accuracy: 78, completedAt: 2000, updatedAt: 2000 }),
    ];
    const recent = buildRecentGames([older, latest], historical);
    const insight = buildLastGameInsight(recent[0] ?? null, historical, [older, latest]);
    expect(insight?.analysis).toBeNull();
    expect(insight?.accuracy).toBeNull();
    expect(insight?.accuracyDelta).toBeNull();
    expect(insight?.mistakeSummary).toBeNull();
    expect(insight?.sparkline.map((point) => point.accuracy)).toEqual([78]);

    expect(buildLastGameInsight(null, historical, [older, latest])).toBeNull();
  });
});

describe('format helpers', () => {
  it('formats accuracy values and deltas', () => {
    expect(formatAccuracy(84.5)).toBe('84.5%');
    expect(formatAccuracy(100)).toBe('100.0%');
    expect(formatAccuracy(null)).toBe('—');
    expect(formatAccuracyDelta(6.5)).toBe('+6.5 vs previous analyzed game');
    expect(formatAccuracyDelta(-3.25)).toBe('−3.3 vs previous analyzed game');
    expect(formatAccuracyDelta(0)).toBe('No accuracy change vs previous analyzed game');
  });

  it('formats mistake summaries with clean-game fallback', () => {
    expect(
      formatMistakeSummary({
        brilliant: 0,
        great: 0,
        tricky: 0,
        best: 10,
        excellent: 0,
        good: 5,
        book: 0,
        inaccuracy: 0,
        mistake: 0,
        miss: 0,
        blunder: 0,
      }),
    ).toBe('Clean game — no mistakes flagged.');
    expect(
      formatMistakeSummary({
        brilliant: 0,
        great: 0,
        tricky: 0,
        best: 10,
        excellent: 0,
        good: 5,
        book: 0,
        inaccuracy: 2,
        mistake: 1,
        miss: 0,
        blunder: 0,
      }),
    ).toBe('2 inaccuracies · 1 mistake · 0 misses · 0 blunders');
    expect(
      formatMistakeSummary({
        brilliant: 0,
        great: 0,
        tricky: 0,
        best: 1,
        excellent: 0,
        good: 1,
        book: 0,
        inaccuracy: 1,
        mistake: 3,
        miss: 0,
        blunder: 2,
      }),
    ).toBe('1 inaccuracy · 3 mistakes · 0 misses · 2 blunders');
  });
});

describe('buildHomePracticeStats', () => {
  it('aggregates due puzzles, weakest theme, streak and analysis counts', () => {
    const puzzles = [
      makePuzzle({
        id: 'due',
        theme: 'missed_capture',
        themes: ['missed_capture'],
        winPercentDrop: 40,
        dueAt: NOW - 1000,
      }),
      makePuzzle({
        id: 'later',
        theme: 'positional',
        themes: ['positional'],
        winPercentDrop: 10,
        dueAt: NOW + 100_000,
      }),
    ];
    const events = [
      makePuzzleEvent({
        puzzleId: 'due',
        theme: 'missed_capture',
        result: 'solved',
        reviewedAt: NOW - 3_600_000,
      }),
      makePuzzleEvent({
        id: 2,
        puzzleId: 'later',
        theme: 'positional',
        result: 'failed',
        reviewedAt: NOW - 7_200_000,
      }),
    ];
    const analyses = [
      makeAnalysis({
        gameId: older.id,
        accuracy: 78,
        completedAt: NOW - 8000,
        updatedAt: NOW - 8000,
      }),
      makeAnalysis({
        gameId: latest.id,
        accuracy: 84.5,
        completedAt: NOW - 4000,
        updatedAt: NOW - 4000,
      }),
      makeAnalysis({ gameId: oldest.id, status: 'failed', completedAt: null }),
    ];

    const moves = [
      makeMove({ gameId: older.id, color: 'w', classification: 'blunder' }),
      makeMove({ gameId: older.id, ply: 3, color: 'w', classification: 'best' }),
      makeMove({ gameId: latest.id, ply: 2, color: 'b', classification: 'best' }),
    ];

    const stats = buildHomePracticeStats({
      analyses,
      games: [older, latest, oldest],
      puzzles,
      events,
      moves,
      now: NOW,
    });

    expect(stats.dueCount).toBe(1);
    expect(stats.weakest?.theme).toBe('missed_capture');
    expect(stats.weakest?.averageDrop).toBe(40);
    expect(stats.themes.map((theme) => theme.theme)).toEqual(['missed_capture', 'positional']);
    expect(stats.streakDays).toBe(1);
    expect(stats.puzzlesSolved).toBe(1);
    expect(stats.puzzleAttempts).toBe(2);
    expect(stats.solveRate).toBe(50);
    expect(stats.averageAccuracy).toBeCloseTo(81.25);
    expect(stats.blunderRate).toBeCloseTo(100 / 3);
    expect(stats.analyzedGames).toBe(2);
    expect(stats.totalGames).toBe(3);
  });

  it('returns zeroed stats for an empty library', () => {
    expect(
      buildHomePracticeStats({
        analyses: [],
        games: [],
        puzzles: [],
        events: [],
        now: NOW,
      }),
    ).toEqual({
      dueCount: 0,
      themes: [],
      weakest: null,
      streakDays: 0,
      puzzlesSolved: 0,
      puzzleAttempts: 0,
      solveRate: null,
      averageAccuracy: null,
      blunderRate: null,
      analyzedGames: 0,
      totalGames: 0,
    });
  });
});

describe('pickDailyPuzzle', () => {
  it('prefers the highest-drop due puzzle', () => {
    const dueLow = makePuzzle({ id: 'low', winPercentDrop: 20, dueAt: NOW - 5000 });
    const dueHigh = makePuzzle({ id: 'high', winPercentDrop: 55, dueAt: NOW - 1000 });
    const future = makePuzzle({ id: 'future', winPercentDrop: 90, dueAt: NOW + 100_000 });

    expect(pickDailyPuzzle([dueLow, dueHigh, future], NOW)).toEqual({
      puzzle: dueHigh,
      due: true,
    });
  });

  it('falls back to the highest-drop puzzle when none are due', () => {
    const a = makePuzzle({ id: 'a', winPercentDrop: 30, dueAt: NOW + 1000 });
    const b = makePuzzle({ id: 'b', winPercentDrop: 60, dueAt: NOW + 5000 });

    expect(pickDailyPuzzle([a, b], NOW)).toEqual({ puzzle: b, due: false });
  });

  it('returns null for an empty library', () => {
    expect(pickDailyPuzzle([], NOW)).toBeNull();
  });
});
