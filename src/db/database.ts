import Dexie, { type EntityTable, type Table, type Transaction } from 'dexie';
import { classifyMove } from '../features/analysis/classification';
import { computeBookMoves } from '../features/analysis/openingBook';
import { summarizeMovesForSide } from '../features/analysis/summary';
import {
  MOVE_CLASSIFICATIONS,
  normalizeClassificationThresholds,
  type ClassificationThresholds,
  type EngineScore,
  type MistakeTag,
  type MoveClassification,
} from '../features/analysis/types';
import { parsePgn } from '../features/games/pgn';
import type { LocalizedLessonMap, LocalizedPuzzleMap } from '../features/coach/content';
import type { PuzzleTheme } from '../features/puzzles/types';

export type GameSource = 'chesscom' | 'lichess' | 'pgn';
export type UserColor = 'white' | 'black';
export type GameOutcome = 'win' | 'loss' | 'draw';
export type GameResult = '1-0' | '0-1' | '1/2-1/2';
export type TimeClass = 'bullet' | 'blitz' | 'rapid' | 'daily' | 'unknown';
export type AnalysisStatus = 'pending' | 'done' | 'failed';
export type AnalysisRunStatus = 'pending' | 'running' | 'done' | 'failed' | 'cancelled';

export interface GamePlayer {
  username: string;
  rating: number | null;
  result: string;
}

export interface GameEntity {
  /** Stable identifier: chess.com uuid when present, otherwise the game URL. */
  id: string;
  /** Where the game came from. Legacy rows without a source are chess.com games. */
  source?: GameSource;
  url: string;
  /** Normalized lower-case account this game belongs to. */
  username: string;
  userColor: UserColor;
  white: GamePlayer;
  black: GamePlayer;
  result: GameResult;
  userOutcome: GameOutcome;
  timeClass: TimeClass;
  timeControl: string;
  rated: boolean;
  /** Unix timestamp in seconds from chess.com. */
  endTime: number;
  opening: string | null;
  eco: string | null;
  pgn: string;
  /** Unix timestamp in milliseconds. */
  importedAt: number;
  analysisStatus: AnalysisStatus;
}

export interface ProfileEntity {
  id: 'local';
  /** Empty string when only other accounts (Lichess, PGN) have been used. */
  chesscomUsername: string;
  lichessUsername?: string;
  lastSyncedAt: number | null;
  lichessLastSyncedAt?: number | null;
  updatedAt: number;
}

export interface SyncMonthEntity {
  /** Archive URL (unique per user/month). */
  url: string;
  username: string;
  fetchedAt: number;
  gameCount: number;
}

export interface AnalysisEntity {
  gameId: string;
  depth: number;
  thresholds: ClassificationThresholds;
  status: AnalysisRunStatus;
  totalMoves: number;
  analyzedMoves: number;
  /** Mean per-move accuracy (0-100) for the library user, or null. */
  accuracy: number | null;
  averageCpLoss: number | null;
  counts: Record<MoveClassification, number>;
  error: string | null;
  createdAt: number;
  updatedAt: number;
  completedAt: number | null;
}

export interface MoveEvalEntity {
  gameId: string;
  /** 1-based half-move number from the start of the game. */
  ply: number;
  moveNumber: number;
  color: 'w' | 'b';
  san: string;
  uci: string;
  from: string;
  to: string;
  fenBefore: string;
  fenAfter: string;
  /** Side-to-move (mover) perspective. */
  evalBefore: EngineScore;
  /** Side-to-move (opponent) perspective. */
  evalAfter: EngineScore;
  bestMove: string | null;
  bestMoveSan: string | null;
  /** Best-play principal variation in UCI notation when available. */
  bestLine?: string[];
  playedBest: boolean;
  moverWinPercentBefore: number;
  moverWinPercentAfter: number;
  winPercentDrop: number;
  cpLoss: number;
  classification: MoveClassification;
  tags: MistakeTag[];
  depth: number;
}

export interface EvalCacheEntity {
  /** `${normalizedFen}|${requestedDepth}` */
  key: string;
  fen: string;
  depth: number;
  reachedDepth: number;
  score: EngineScore;
  bestMove: string | null;
  pv: string[];
  createdAt: number;
}

export type PuzzleReviewResult = 'solved' | 'failed';
export type PuzzleOrigin = 'game' | 'generated';
export type PuzzleDifficulty = 'easy' | 'medium' | 'hard';

export interface PuzzleEntity {
  /** Stable identifier: `${gameId}:${ply}` for game puzzles, `generated:<hash>` otherwise. */
  id: string;
  /** Where the puzzle came from. Legacy rows without a value are game puzzles. */
  origin?: PuzzleOrigin;
  /** Game puzzles point at their source game; generated puzzles use `'generated'`. */
  gameId: string;
  ply: number;
  moveNumber: number;
  /** Side to move in the puzzle position (the player solving it). */
  sideToMove: 'w' | 'b';
  fen: string;
  bestMove: string;
  bestMoveSan: string;
  /** Game puzzles store the engine PV; generated puzzles store the full solution line. */
  bestLine: string[];
  /** Generated puzzle title, in the primary generation locale. */
  title?: string;
  /** Generated puzzle explanation, in the primary generation locale. */
  explanation?: string;
  /** Generated puzzle text keyed by UI locale so switching language keeps content localized. */
  translations?: LocalizedPuzzleMap;
  /** Generated puzzle difficulty hint. */
  difficulty?: PuzzleDifficulty;
  /** Generated lesson this puzzle belongs to. */
  lessonId?: string;
  playedMove: string;
  playedMoveSan: string;
  classification: MoveClassification;
  tags: MistakeTag[];
  themes: PuzzleTheme[];
  theme: PuzzleTheme;
  winPercentDrop: number;
  cpLoss: number;
  repetitions: number;
  intervalDays: number;
  easeFactor: number;
  lapses: number;
  dueAt: number;
  lastReviewedAt: number | null;
  lastResult: PuzzleReviewResult | null;
  timesSolved: number;
  timesFailed: number;
  createdAt: number;
  updatedAt: number;
}

export interface PuzzleReviewEvent {
  id?: number;
  puzzleId: string;
  gameId: string;
  theme: PuzzleTheme;
  result: PuzzleReviewResult;
  reviewedAt: number;
}

export interface CoachLessonEntity {
  id: string;
  title: string;
  summary: string;
  concept: string;
  tips: string[];
  theme: PuzzleTheme;
  puzzleIds: string[];
  moveCount: number;
  locale: string;
  /** Localized lesson text keyed by UI locale so switching language keeps content localized. */
  translations?: LocalizedLessonMap;
  analyzedGames: number;
  /** Source game when the lesson was generated from one game analysis. */
  gameId?: string;
  createdAt: number;
}

export interface SettingsEntity {
  id: 'local';
  analysisDepth: number;
  thresholds: ClassificationThresholds;
  updatedAt: number;
}

function countsEqual(
  left: Record<MoveClassification, number>,
  right: Record<MoveClassification, number>,
): boolean {
  return MOVE_CLASSIFICATIONS.every(
    (classification) => left[classification] === right[classification],
  );
}

async function reclassifyStoredMoves(tx: Transaction): Promise<void> {
  const analysesTable = tx.table<AnalysisEntity, string>('analyses');
  const moveTable = tx.table<MoveEvalEntity, [string, number]>('moveEvals');
  const gameTable = tx.table<GameEntity, string>('games');
  const analyses = await analysesTable.toArray();
  for (const analysis of analyses) {
    const thresholds = normalizeClassificationThresholds(analysis.thresholds);
    if (
      thresholds.excellent !== analysis.thresholds.excellent ||
      thresholds.inaccuracy !== analysis.thresholds.inaccuracy ||
      thresholds.mistake !== analysis.thresholds.mistake ||
      thresholds.miss !== analysis.thresholds.miss ||
      thresholds.blunder !== analysis.thresholds.blunder
    ) {
      await analysesTable.update(analysis.gameId, { thresholds });
    }
    const game = await gameTable.get(analysis.gameId);
    let bookFlags: boolean[] = [];
    if (game) {
      try {
        const parsed = parsePgn(game.pgn);
        bookFlags = computeBookMoves(
          parsed.moves.map((move) => move.san),
          parsed.startFen,
        );
      } catch {
        bookFlags = [];
      }
    }
    const moves = await moveTable.where('gameId').equals(analysis.gameId).toArray();
    for (const move of moves) {
      const classification = classifyMove({
        fenBefore: move.fenBefore,
        fenAfter: move.fenAfter,
        playedUci: move.uci,
        bestMove: move.bestMove,
        evalBefore: move.evalBefore,
        evalAfter: move.evalAfter,
        moverWinPercentBefore: move.moverWinPercentBefore,
        moverWinPercentAfter: move.moverWinPercentAfter,
        winPercentDrop: move.winPercentDrop,
        playedBest: move.playedBest,
        isBook: bookFlags[move.ply - 1] === true,
        thresholds,
      });
      if (classification !== move.classification) {
        await moveTable.update([move.gameId, move.ply], { classification });
      }
    }
  }
}

async function recomputeStoredSummaries(tx: Transaction): Promise<void> {
  const analysesTable = tx.table<AnalysisEntity, string>('analyses');
  const moveTable = tx.table<MoveEvalEntity, [string, number]>('moveEvals');
  const gameTable = tx.table<GameEntity, string>('games');
  const analyses = await analysesTable.toArray();
  for (const analysis of analyses) {
    if (analysis.accuracy === null) continue;
    const game = await gameTable.get(analysis.gameId);
    if (!game) continue;
    const moves = await moveTable.where('gameId').equals(analysis.gameId).toArray();
    if (moves.length === 0) continue;
    const userSide = game.userColor === 'white' ? 'w' : 'b';
    const summary = summarizeMovesForSide(moves, userSide);
    if (summary.accuracy === null) continue;
    const changed =
      summary.accuracy !== analysis.accuracy ||
      summary.averageCpLoss !== analysis.averageCpLoss ||
      !countsEqual(analysis.counts, summary.counts);
    if (changed) {
      await analysesTable.update(analysis.gameId, {
        accuracy: summary.accuracy,
        averageCpLoss: summary.averageCpLoss,
        counts: summary.counts,
      });
    }
  }
}

export class ChessShinpoDB extends Dexie {
  games!: EntityTable<GameEntity, 'id'>;
  profile!: EntityTable<ProfileEntity, 'id'>;
  syncMonths!: EntityTable<SyncMonthEntity, 'url'>;
  analyses!: EntityTable<AnalysisEntity, 'gameId'>;
  moveEvals!: Table<MoveEvalEntity, [string, number]>;
  evalCache!: EntityTable<EvalCacheEntity, 'key'>;
  puzzles!: EntityTable<PuzzleEntity, 'id'>;
  reviewEvents!: EntityTable<PuzzleReviewEvent, 'id'>;
  coachLessons!: EntityTable<CoachLessonEntity, 'id'>;
  settings!: EntityTable<SettingsEntity, 'id'>;

  constructor(name = 'chess-shinpo') {
    super(name);
    this.version(1).stores({
      games: 'id, username, endTime, timeClass, userOutcome, [username+endTime]',
      profile: 'id',
      syncMonths: 'url, username',
    });
    this.version(2).stores({
      games: 'id, username, endTime, timeClass, userOutcome, [username+endTime]',
      profile: 'id',
      syncMonths: 'url, username',
      analyses: 'gameId, status, updatedAt',
      moveEvals: '[gameId+ply], gameId, classification',
      evalCache: 'key, fen, createdAt',
    });
    this.version(3).stores({
      games: 'id, username, endTime, timeClass, userOutcome, [username+endTime]',
      profile: 'id',
      syncMonths: 'url, username',
      analyses: 'gameId, status, updatedAt',
      moveEvals: '[gameId+ply], gameId, classification',
      evalCache: 'key, fen, createdAt',
      puzzles: 'id, gameId, theme, dueAt, [theme+dueAt]',
      reviewEvents: '++id, puzzleId, gameId, theme, reviewedAt',
    });
    this.version(4).stores({
      games: 'id, username, endTime, timeClass, userOutcome, [username+endTime]',
      profile: 'id',
      syncMonths: 'url, username',
      analyses: 'gameId, status, updatedAt',
      moveEvals: '[gameId+ply], gameId, classification',
      evalCache: 'key, fen, createdAt',
      puzzles: 'id, gameId, theme, dueAt, [theme+dueAt]',
      reviewEvents: '++id, puzzleId, gameId, theme, reviewedAt',
      settings: 'id',
    });
    this.version(5)
      .stores({
        games: 'id, username, endTime, timeClass, userOutcome, [username+endTime]',
        profile: 'id',
        syncMonths: 'url, username',
        analyses: 'gameId, status, updatedAt',
        moveEvals: '[gameId+ply], gameId, classification',
        evalCache: 'key, fen, createdAt',
        puzzles: 'id, gameId, theme, dueAt, [theme+dueAt]',
        reviewEvents: '++id, puzzleId, gameId, theme, reviewedAt',
        settings: 'id',
      })
      .upgrade(async (tx) => {
        // v5 stores accuracy as the mean of per-move accuracies derived from a
        // win-percentage drop curve. Recompute old summaries from saved move
        // rows without re-running the engine.
        await recomputeStoredSummaries(tx);
      });
    this.version(6)
      .stores({
        games: 'id, username, endTime, timeClass, userOutcome, [username+endTime]',
        profile: 'id',
        syncMonths: 'url, username',
        analyses: 'gameId, status, updatedAt',
        moveEvals: '[gameId+ply], gameId, classification',
        evalCache: 'key, fen, createdAt',
        puzzles: 'id, gameId, theme, dueAt, [theme+dueAt]',
        reviewEvents: '++id, puzzleId, gameId, theme, reviewedAt',
        settings: 'id',
      })
      .upgrade(async (tx) => {
        // v6 recomputes accuracy with the APEX model (closer to chess.com's
        // CAPS2) and refreshes user-only counts and average centipawn loss.
        await recomputeStoredSummaries(tx);
      });
    this.version(7)
      .stores({
        games: 'id, username, endTime, timeClass, userOutcome, [username+endTime]',
        profile: 'id',
        syncMonths: 'url, username',
        analyses: 'gameId, status, updatedAt',
        moveEvals: '[gameId+ply], gameId, classification',
        evalCache: 'key, fen, createdAt',
        puzzles: 'id, gameId, theme, dueAt, [theme+dueAt]',
        reviewEvents: '++id, puzzleId, gameId, theme, reviewedAt',
        settings: 'id',
      })
      .upgrade(async (tx) => {
        // v7 expands move labels and thresholds; migrate legacy threshold rows,
        // reclassify stored moves from saved evaluations, then refresh counts.
        const settingsTable = tx.table<SettingsEntity, string>('settings');
        const settings = await settingsTable.get('local');
        if (settings) {
          await settingsTable.update('local', {
            thresholds: normalizeClassificationThresholds(settings.thresholds),
          });
        }
        await reclassifyStoredMoves(tx);
        await recomputeStoredSummaries(tx);
      });
    this.version(8).stores({
      games: 'id, username, endTime, timeClass, userOutcome, [username+endTime]',
      profile: 'id',
      syncMonths: 'url, username',
      analyses: 'gameId, status, updatedAt',
      moveEvals: '[gameId+ply], gameId, classification',
      evalCache: 'key, fen, createdAt',
      puzzles: 'id, gameId, theme, dueAt, [theme+dueAt], lessonId',
      reviewEvents: '++id, puzzleId, gameId, theme, reviewedAt',
      coachLessons: 'id, createdAt, theme',
      settings: 'id',
    });
  }
}

export const db = new ChessShinpoDB();
