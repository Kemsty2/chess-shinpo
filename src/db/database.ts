import Dexie, { type EntityTable } from 'dexie';

export type UserColor = 'white' | 'black';
export type GameOutcome = 'win' | 'loss' | 'draw';
export type GameResult = '1-0' | '0-1' | '1/2-1/2';
export type TimeClass = 'bullet' | 'blitz' | 'rapid' | 'daily' | 'unknown';
export type AnalysisStatus = 'pending' | 'done' | 'failed';

export interface GamePlayer {
  username: string;
  rating: number | null;
  result: string;
}

export interface GameEntity {
  /** Stable identifier: chess.com uuid when present, otherwise the game URL. */
  id: string;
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
  chesscomUsername: string;
  lastSyncedAt: number | null;
  updatedAt: number;
}

export interface SyncMonthEntity {
  /** Archive URL (unique per user/month). */
  url: string;
  username: string;
  fetchedAt: number;
  gameCount: number;
}

export class ChessShinpoDB extends Dexie {
  games!: EntityTable<GameEntity, 'id'>;
  profile!: EntityTable<ProfileEntity, 'id'>;
  syncMonths!: EntityTable<SyncMonthEntity, 'url'>;

  constructor(name = 'chess-shinpo') {
    super(name);
    this.version(1).stores({
      games: 'id, username, endTime, timeClass, userOutcome, [username+endTime]',
      profile: 'id',
      syncMonths: 'url, username',
    });
  }
}

export const db = new ChessShinpoDB();
