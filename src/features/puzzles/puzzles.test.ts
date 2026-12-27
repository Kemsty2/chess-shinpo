import { describe, expect, it } from 'vitest';
import { resetI18n } from '../../i18n';
import { makeGame, makeMove, makePuzzle, START_FEN } from '../../test/fixtures/puzzles';
import { THEME_LESSONS } from './lessonContent';
import {
  DAY_MS,
  RELEARN_DELAY_MS,
  gradeForResult,
  isPuzzleDue,
  puzzleMastery,
  reviewPuzzle,
  scheduleReview,
} from './srs';
import {
  THEME_LABELS,
  PUZZLE_THEMES,
  isPuzzleTheme,
  themeForTags,
  themesForTags,
  type PuzzleTheme,
} from './types';
import { buildPuzzleId, buildPuzzlesForGame, isPuzzleCandidate, userMoveColor } from './generate';
import {
  findPuzzleMove,
  isCorrectPuzzleMove,
  legalDestinations,
  explainPuzzle,
  puzzleBestLineMoves,
  puzzleBestLineSan,
  puzzlePrompt,
} from './answer';
import { getDuePuzzles, getThemeExamples, summarizeThemes, weakestTheme } from './summary';

const NOW = 1_000_000;

function puzzle(overrides: Parameters<typeof makePuzzle>[0] = {}) {
  return makePuzzle(overrides);
}

describe('puzzle themes', () => {
  it('maps mistake tags to canonical themes with a positional fallback', () => {
    expect(PUZZLE_THEMES).toContain('positional');
    expect(THEME_LABELS.missed_capture).toBe('Missed capture');
    expect(themeForTags(['missed_fork', 'missed_capture'])).toBe('missed_capture');
    expect(themesForTags(['missed_fork', 'missed_capture'])).toEqual([
      'missed_capture',
      'missed_fork',
    ]);
    expect(themeForTags([])).toBe('positional');
    expect(themesForTags([])).toEqual(['positional']);
  });

  it('validates theme names', () => {
    expect(isPuzzleTheme('missed_mate')).toBe(true);
    expect(isPuzzleTheme('positional')).toBe(true);
    expect(isPuzzleTheme('unknown')).toBe(false);
    expect(isPuzzleTheme(null)).toBe(false);
  });

  it('ships concept copy and tips for every theme', () => {
    for (const theme of PUZZLE_THEMES) {
      const lesson = THEME_LESSONS[theme];
      expect(lesson.concept.length).toBeGreaterThan(40);
      expect(lesson.tips.length).toBeGreaterThanOrEqual(2);
      expect(lesson.tips.every((tip) => tip.trim().length > 0)).toBe(true);
    }
  });
});

describe('spaced repetition scheduling', () => {
  it('advances new puzzles through good reviews using SM-2 style intervals', () => {
    const fresh = { repetitions: 0, intervalDays: 0, easeFactor: 2.5, lapses: 0 };
    const first = scheduleReview(fresh, 'good', NOW);
    expect(first).toMatchObject({
      repetitions: 1,
      intervalDays: 1,
      easeFactor: 2.5,
      lapses: 0,
      dueAt: NOW + DAY_MS,
      lastReviewedAt: NOW,
      lastResult: 'solved',
    });

    const second = scheduleReview(first, 'good', NOW + DAY_MS);
    expect(second).toMatchObject({
      repetitions: 2,
      intervalDays: 6,
      dueAt: NOW + DAY_MS + 6 * DAY_MS,
    });

    const third = scheduleReview(second, 'good', NOW);
    expect(third.repetitions).toBe(3);
    expect(third.intervalDays).toBe(15);
  });

  it('schedules relearn delays and ease penalties for failures', () => {
    const failed = scheduleReview(
      { repetitions: 3, intervalDays: 15, easeFactor: 2.5, lapses: 1 },
      'again',
      NOW,
    );
    expect(failed).toMatchObject({
      repetitions: 0,
      intervalDays: 0,
      lapses: 2,
      dueAt: NOW + RELEARN_DELAY_MS,
      lastReviewedAt: NOW,
      lastResult: 'failed',
    });
    expect(failed.easeFactor).toBeCloseTo(2.3, 5);

    const floored = scheduleReview(
      { repetitions: 0, intervalDays: 0, easeFactor: 1.35, lapses: 4 },
      'again',
      NOW,
    );
    expect(floored.easeFactor).toBe(1.3);
  });

  it('supports hard and easy reviews', () => {
    const hard = scheduleReview(
      { repetitions: 4, intervalDays: 10, easeFactor: 2.5, lapses: 0 },
      'hard',
      NOW,
    );
    expect(hard).toMatchObject({ repetitions: 5, intervalDays: 12 });
    expect(hard.easeFactor).toBeCloseTo(2.35, 5);

    const hardNew = scheduleReview(
      { repetitions: 0, intervalDays: 0, easeFactor: 2.5, lapses: 0 },
      'hard',
      NOW,
    );
    expect(hardNew).toMatchObject({ repetitions: 1, intervalDays: 1 });

    const easyNew = scheduleReview(
      { repetitions: 0, intervalDays: 0, easeFactor: 2.5, lapses: 0 },
      'easy',
      NOW,
    );
    expect(easyNew).toMatchObject({ repetitions: 1, intervalDays: 2 });
    expect(easyNew.easeFactor).toBeCloseTo(2.65, 5);

    const easyCapped = scheduleReview(
      { repetitions: 2, intervalDays: 6, easeFactor: 2.95, lapses: 0 },
      'easy',
      NOW,
    );
    expect(easyCapped.easeFactor).toBe(3);
    expect(easyCapped.intervalDays).toBeGreaterThanOrEqual(20);
  });

  it('maps answer outcomes to grades and computes mastery and due state', () => {
    expect(gradeForResult('solved')).toBe('good');
    expect(gradeForResult('failed')).toBe('again');
    expect(puzzleMastery(0)).toBe(0);
    expect(puzzleMastery(1)).toBe(5);
    expect(puzzleMastery(10)).toBe(48);
    expect(puzzleMastery(21)).toBe(100);
    expect(puzzleMastery(60)).toBe(100);
    expect(isPuzzleDue({ dueAt: NOW }, NOW)).toBe(true);
    expect(isPuzzleDue({ dueAt: NOW + 1 }, NOW)).toBe(false);
  });

  it('applies a review to a puzzle without mutating it', () => {
    const original = puzzle({ timesSolved: 1, timesFailed: 2 });
    const solved = reviewPuzzle(original, 'solved', NOW);
    expect(original.timesSolved).toBe(1);
    expect(solved).toMatchObject({
      timesSolved: 2,
      timesFailed: 2,
      repetitions: 1,
      intervalDays: 1,
      lastResult: 'solved',
      updatedAt: NOW,
    });

    const failed = reviewPuzzle(solved, 'failed', NOW + DAY_MS);
    expect(failed).toMatchObject({
      timesSolved: 2,
      timesFailed: 3,
      repetitions: 0,
      intervalDays: 0,
      lapses: 1,
      lastResult: 'failed',
    });
  });
});

describe('puzzle generation', () => {
  it('filters to the user severe mistakes that missed the engine best move', () => {
    const game = makeGame();
    expect(userMoveColor(game)).toBe('w');
    expect(buildPuzzleId('game-1', 9)).toBe('game-1:9');

    const best = makeMove({ ply: 1 });
    const opponentBlunder = makeMove({
      ply: 2,
      color: 'b',
      moveNumber: 1,
      uci: 'e7e5',
      bestMove: 'e7e5',
      classification: 'blunder',
      winPercentDrop: 40,
    });
    const userBlunder = makeMove({
      ply: 9,
      moveNumber: 5,
      san: 'c4',
      uci: 'c2c4',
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
    const noBest = makeMove({
      ply: 11,
      moveNumber: 6,
      color: 'w',
      classification: 'mistake',
      bestMove: null,
    });
    const playedBest = makeMove({
      ply: 13,
      moveNumber: 7,
      color: 'w',
      classification: 'inaccuracy',
      bestMove: 'a2a3',
      uci: 'a2a3',
    });

    expect(isPuzzleCandidate(best, 'w')).toBe(false);
    expect(isPuzzleCandidate(opponentBlunder, 'w')).toBe(false);
    expect(isPuzzleCandidate(noBest, 'w')).toBe(false);
    expect(isPuzzleCandidate(playedBest, 'w')).toBe(false);
    expect(isPuzzleCandidate(userBlunder, 'w')).toBe(true);

    const puzzles = buildPuzzlesForGame(game, [noBest, userBlunder, best, opponentBlunder], NOW);
    expect(puzzles).toHaveLength(1);
    expect(puzzles[0]).toMatchObject({
      id: `${game.id}:9`,
      gameId: game.id,
      ply: 9,
      moveNumber: 5,
      sideToMove: 'w',
      fen: START_FEN,
      bestMove: 'd2d4',
      bestMoveSan: 'd4',
      bestLine: ['d2d4', 'd7d5'],
      playedMove: 'c2c4',
      playedMoveSan: 'c4',
      classification: 'blunder',
      tags: ['missed_capture'],
      themes: ['missed_capture'],
      theme: 'missed_capture',
      winPercentDrop: 42,
      cpLoss: 440,
      repetitions: 0,
      intervalDays: 0,
      easeFactor: 2.5,
      lapses: 0,
      dueAt: NOW,
      lastReviewedAt: null,
      lastResult: null,
      timesSolved: 0,
      timesFailed: 0,
      createdAt: NOW,
      updatedAt: NOW,
    });
  });

  it('uses the fallback theme and best line when tags or pv are missing', () => {
    const game = makeGame();
    const move = makeMove({
      ply: 5,
      moveNumber: 3,
      uci: 'g1f3',
      san: 'Nf3',
      bestMove: 'd2d4',
      bestMoveSan: 'd4',
      bestLine: undefined,
      classification: 'mistake',
      tags: [],
      winPercentDrop: 25,
      cpLoss: 120,
    });
    const [built] = buildPuzzlesForGame(game, [move], NOW);
    expect(built).toMatchObject({
      theme: 'positional',
      themes: ['positional'],
      bestLine: ['d2d4'],
    });

    const mismatched = makeMove({
      ...move,
      ply: 7,
      moveNumber: 4,
      bestLine: ['e2e4', 'e7e5'],
    });
    const [fallback] = buildPuzzlesForGame(game, [mismatched], NOW);
    expect(fallback?.bestLine).toEqual(['d2d4']);
  });

  it('creates puzzles for a black player from black moves', () => {
    const game = makeGame({
      uuid: 'game-black',
      pgn: '[Event "Test"]\n\n1. e4 e5 *',
      white: { username: 'rival', rating: 1200, result: 'resigned' },
      black: { username: 'alexmorgan', rating: 1200, result: 'win' },
    });
    expect(userMoveColor(game)).toBe('b');
    const move = makeMove({
      ply: 2,
      moveNumber: 1,
      color: 'b',
      uci: 'e7e5',
      san: 'e5',
      bestMove: 'c7c5',
      bestMoveSan: 'c5',
      classification: 'blunder',
      tags: ['missed_fork'],
    });
    const [built] = buildPuzzlesForGame(game, [move], NOW);
    expect(built).toMatchObject({
      sideToMove: 'b',
      theme: 'missed_fork',
      moveNumber: 1,
    });
  });

  it('preserves scheduling when regenerating an unchanged puzzle and resets changed ones', () => {
    const game = makeGame();
    const move = makeMove({
      ply: 9,
      moveNumber: 5,
      uci: 'c2c4',
      san: 'c4',
      bestMove: 'd2d4',
      bestMoveSan: 'd4',
      classification: 'blunder',
      tags: ['missed_capture'],
      winPercentDrop: 42,
    });
    const existing = puzzle({
      id: `${game.id}:9`,
      gameId: game.id,
      fen: START_FEN,
      bestMove: 'd2d4',
      playedMove: 'c2c4',
      repetitions: 3,
      intervalDays: 15,
      easeFactor: 2.2,
      lapses: 1,
      dueAt: 9000,
      lastReviewedAt: 7000,
      lastResult: 'solved',
      timesSolved: 4,
      timesFailed: 1,
      createdAt: 500,
      updatedAt: 7000,
    });
    const [kept] = buildPuzzlesForGame(game, [{ ...move, winPercentDrop: 50 }], NOW, [existing]);
    expect(kept).toMatchObject({
      repetitions: 3,
      intervalDays: 15,
      easeFactor: 2.2,
      lapses: 1,
      dueAt: 9000,
      lastReviewedAt: 7000,
      lastResult: 'solved',
      timesSolved: 4,
      timesFailed: 1,
      createdAt: 500,
      updatedAt: NOW,
      winPercentDrop: 50,
    });

    const changed = buildPuzzlesForGame(
      game,
      [{ ...move, bestMove: 'g1f3', bestMoveSan: 'Nf3' }],
      NOW,
      [existing],
    )[0];
    expect(changed).toMatchObject({
      bestMove: 'g1f3',
      repetitions: 0,
      intervalDays: 0,
      easeFactor: 2.5,
      dueAt: NOW,
      timesSolved: 0,
      timesFailed: 0,
      createdAt: NOW,
    });
  });
});

describe('puzzle answers', () => {
  it('lists legal destinations and resolves moves including promotion', () => {
    expect(legalDestinations(START_FEN, 'e2')).toEqual(['e3', 'e4']);
    expect(legalDestinations(START_FEN, 'g1')).toEqual(['f3', 'h3']);
    expect(legalDestinations(START_FEN, 'e4')).toEqual([]);
    expect(legalDestinations('not a fen', 'e2')).toEqual([]);

    expect(findPuzzleMove(START_FEN, 'e2', 'e4')).toMatchObject({
      from: 'e2',
      to: 'e4',
      uci: 'e2e4',
      san: 'e4',
    });
    expect(findPuzzleMove(START_FEN, 'e2', 'e5')).toBeNull();

    const promoFen = '4k3/P7/8/8/8/8/8/4K3 w - - 0 1';
    expect(legalDestinations(promoFen, 'a7')).toEqual(['a8']);
    expect(findPuzzleMove(promoFen, 'a7', 'a8')).toMatchObject({
      uci: 'a7a8q',
      promotion: 'q',
    });
    expect(findPuzzleMove('bad fen', 'a7', 'a8')).toBeNull();
  });

  it('checks answers and describes the puzzle', () => {
    const p = puzzle();
    expect(isCorrectPuzzleMove(p, 'd2d4')).toBe(true);
    expect(isCorrectPuzzleMove(p, 'c2c4')).toBe(false);
    expect(puzzlePrompt(p)).toBe('White to play');
    expect(puzzlePrompt(puzzle({ sideToMove: 'b' }))).toBe('Black to play');
    expect(puzzleBestLineSan(p)).toEqual(['d4', 'd5']);
    expect(puzzleBestLineMoves(p).map((move) => move.san)).toEqual(['d4', 'd5']);
    expect(
      puzzleBestLineMoves(puzzle({ bestLine: ['c2c4'], bestMove: 'd2d4' })).map((move) => move.san),
    ).toEqual(['d4']);

    expect(explainPuzzle(p)).toBe('A capture was available. Best was 5. d4.');
    expect(
      explainPuzzle(
        puzzle({ theme: 'missed_mate', sideToMove: 'b', moveNumber: 3, bestMoveSan: 'Qf2' }),
      ),
    ).toBe('A forced mate was available. Best was 3... Qf2.');
    expect(explainPuzzle(puzzle({ theme: 'allowed_mate', tags: ['allowed_mate'] }))).toContain(
      'allowed a forced mate',
    );
    expect(
      explainPuzzle(puzzle({ theme: 'allowed_capture', tags: ['allowed_capture'] })),
    ).toContain('left a capture');
    expect(explainPuzzle(puzzle({ theme: 'missed_fork', tags: ['missed_fork'] }))).toContain(
      'fork',
    );
    expect(explainPuzzle(puzzle({ theme: 'positional', tags: [] }))).toContain(
      'A stronger move was available',
    );
  });

  it('uses the active locale explanation for generated puzzles when available', () => {
    const generated = puzzle({
      origin: 'generated',
      gameId: 'generated',
      title: 'Back rank mate',
      explanation: 'Ra8 is checkmate.',
      translations: {
        en: { title: 'Back rank mate', explanation: 'Ra8 is checkmate.' },
        fr: { title: 'Mat du couloir', explanation: 'Ra8 est mat.' },
      },
    });
    expect(explainPuzzle(generated)).toBe('Ra8 is checkmate.');
    resetI18n('fr');
    expect(explainPuzzle(generated)).toBe('Ra8 est mat.');
  });
});

describe('theme summaries and queues', () => {
  const themeOrder: PuzzleTheme[] = ['missed_capture', 'positional'];

  it('summarizes themes by weighted loss and mastery', () => {
    const puzzles = [
      puzzle({
        id: 'a',
        theme: 'missed_capture',
        themes: ['missed_capture'],
        winPercentDrop: 40,
        dueAt: NOW - 10,
        intervalDays: 21,
        timesSolved: 2,
        timesFailed: 1,
        lastReviewedAt: 500,
      }),
      puzzle({
        id: 'b',
        theme: 'missed_capture',
        themes: ['missed_capture'],
        winPercentDrop: 20,
        dueAt: NOW + 1000,
        intervalDays: 0,
        timesSolved: 1,
        timesFailed: 0,
        lastReviewedAt: 900,
      }),
      puzzle({
        id: 'c',
        theme: 'positional',
        themes: ['positional'],
        winPercentDrop: 30,
        dueAt: NOW - 5,
      }),
    ];
    const summaries = summarizeThemes(puzzles, NOW);
    expect(summaries.map((s) => s.theme)).toEqual(themeOrder);
    expect(summaries[0]).toMatchObject({
      theme: 'missed_capture',
      count: 2,
      dueCount: 1,
      weightedLoss: 60,
      averageDrop: 30,
      mastery: 50,
      attempts: 4,
      solved: 3,
      lastDrilledAt: 900,
    });
    expect(summaries[1]).toMatchObject({
      theme: 'positional',
      count: 1,
      dueCount: 1,
      weightedLoss: 30,
      averageDrop: 30,
      mastery: 0,
      lastDrilledAt: null,
    });
    expect(weakestTheme(summaries)?.theme).toBe('missed_capture');
    expect(weakestTheme([])).toBeNull();
  });

  it('filters due puzzles by theme and sorts themes by weight', () => {
    const puzzles = [
      puzzle({
        id: 'due-late',
        dueAt: NOW - 10,
        winPercentDrop: 20,
        theme: 'positional',
        themes: ['positional'],
      }),
      puzzle({
        id: 'due-early',
        dueAt: NOW - 100,
        winPercentDrop: 10,
        theme: 'missed_capture',
        themes: ['missed_capture'],
      }),
      puzzle({
        id: 'future',
        dueAt: NOW + 100,
        theme: 'missed_capture',
        themes: ['missed_capture'],
      }),
      puzzle({
        id: 'due-heavy',
        dueAt: NOW - 10,
        winPercentDrop: 50,
        theme: 'missed_capture',
        themes: ['missed_capture'],
      }),
    ];
    expect(getDuePuzzles(puzzles, NOW).map((p) => p.id)).toEqual([
      'due-early',
      'due-heavy',
      'due-late',
    ]);
    expect(getDuePuzzles(puzzles, NOW, 'missed_capture').map((p) => p.id)).toEqual([
      'due-early',
      'due-heavy',
    ]);
    expect(getThemeExamples(puzzles, 'missed_capture', 1).map((p) => p.id)).toEqual(['due-heavy']);
  });
});
