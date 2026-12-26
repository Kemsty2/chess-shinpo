import Dexie, { type EntityTable, type Table } from 'dexie';
import type {
  ClassificationThresholds,
  EngineScore,
  MistakeTag,
  MoveClassification,
} from '../features/analysis/types';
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
  /** Coarse accuracy: mean win percentage retained across moves (0-100), or null for no moves. */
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

export interface PuzzleEntity {
  /** Stable identifier: `${gameId}:${ply}`. */
  id: string;
  gameId: string;
  ply: number;
  moveNumber: number;
  /** Side to move in the puzzle position (the player solving it). */
  sideToMove: 'w' | 'b';
  fen: string;
  bestMove: string;
  bestMoveSan: string;
  bestLine: string[];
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

export interface SettingsEntity {
  id: 'local';
  analysisDepth: number;
  thresholds: ClassificationThresholds;
  updatedAt: number;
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
  }
}

export const db = new ChessShinpoDB();
