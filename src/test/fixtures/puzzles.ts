import type {
  AnalysisEntity,
  CoachLessonEntity,
  GameEntity,
  MoveEvalEntity,
  PuzzleEntity,
  PuzzleReviewEvent,
} from '../../db/database';
import type { ChesscomGameRecord } from '../../features/import/gameMapper';
import { USERNAME, makeRecord } from './chesscom';
import { mapChesscomGame } from '../../features/import/gameMapper';

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export function makePuzzle(overrides: Partial<PuzzleEntity> = {}): PuzzleEntity {
  return {
    id: 'game-1:9',
    gameId: 'game-1',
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
    dueAt: 1000,
    lastReviewedAt: null,
    lastResult: null,
    timesSolved: 0,
    timesFailed: 0,
    createdAt: 1000,
    updatedAt: 1000,
    ...overrides,
  };
}

export const MATE_IN_ONE_FEN = '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1';

export function makeGeneratedPuzzle(overrides: Partial<PuzzleEntity> = {}): PuzzleEntity {
  return {
    ...makePuzzle({
      id: 'generated:mate1',
      origin: 'generated',
      gameId: 'generated',
      ply: 1,
      moveNumber: 1,
      sideToMove: 'w',
      fen: MATE_IN_ONE_FEN,
      bestMove: 'a1a8',
      bestMoveSan: 'Ra8#',
      bestLine: ['a1a8'],
      playedMove: '',
      playedMoveSan: '',
      classification: 'best',
      tags: ['missed_mate'],
      themes: ['missed_mate'],
      theme: 'missed_mate',
      winPercentDrop: 0,
      cpLoss: 0,
      title: 'Back rank mate',
      explanation: 'The back rank is weak: Ra8 is checkmate.',
      difficulty: 'easy',
      lessonId: 'coach:lesson-1',
    }),
    ...overrides,
  };
}

export function makeCoachLesson(overrides: Partial<CoachLessonEntity> = {}): CoachLessonEntity {
  return {
    id: 'coach:lesson-1',
    title: 'Finish the attack',
    summary: 'You miss forced mates.',
    concept: 'Check every check first.',
    tips: ['Scan checks.', 'Verify escape squares.'],
    theme: 'missed_mate',
    puzzleIds: ['generated:mate1'],
    moveCount: 1,
    locale: 'en',
    analyzedGames: 2,
    createdAt: 1000,
    ...overrides,
  };
}

export function makePuzzleEvent(overrides: Partial<PuzzleReviewEvent> = {}): PuzzleReviewEvent {
  return {
    id: 1,
    puzzleId: 'game-1:9',
    gameId: 'game-1',
    theme: 'missed_capture',
    result: 'solved',
    reviewedAt: 2000,
    ...overrides,
  };
}

export function makeGame(
  overrides: Partial<ChesscomGameRecord> = {},
  importedAt = 1000,
): GameEntity {
  const mapped = mapChesscomGame(makeRecord(overrides), USERNAME, importedAt);
  if (!mapped) throw new Error('fixture did not map');
  return mapped;
}

export function makeMove(overrides: Partial<MoveEvalEntity> = {}): MoveEvalEntity {
  return {
    gameId: 'game-1',
    ply: 1,
    moveNumber: 1,
    color: 'w',
    san: 'e4',
    uci: 'e2e4',
    from: 'e2',
    to: 'e4',
    fenBefore: START_FEN,
    fenAfter: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
    evalBefore: { type: 'cp', value: 20 },
    evalAfter: { type: 'cp', value: -20 },
    bestMove: 'e2e4',
    bestMoveSan: 'e4',
    bestLine: ['e2e4'],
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

export function makeAnalysis(overrides: Partial<AnalysisEntity> = {}): AnalysisEntity {
  return {
    gameId: 'game-1',
    depth: 12,
    thresholds: { excellent: 2, inaccuracy: 10, mistake: 20, miss: 25, blunder: 30 },
    status: 'done',
    totalMoves: 22,
    analyzedMoves: 22,
    accuracy: 88.5,
    averageCpLoss: 42,
    counts: {
      brilliant: 0,
      great: 0,
      tricky: 0,
      best: 10,
      excellent: 0,
      good: 7,
      book: 0,
      inaccuracy: 2,
      mistake: 2,
      miss: 0,
      blunder: 1,
    },
    error: null,
    createdAt: 1000,
    updatedAt: 2000,
    completedAt: 2000,
    ...overrides,
  };
}
