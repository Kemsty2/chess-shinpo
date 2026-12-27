import type {
  GameEntity,
  GameOutcome,
  GamePlayer,
  GameResult,
  TimeClass,
  UserColor,
} from '../../db/database';
import { normalizeUsername } from '../../db/repositories';
import { t } from '../../i18n';
import type { MappedGames } from './gameMapper';

export interface LichessPlayer {
  user?: { name?: string; id?: string };
  rating?: number;
}

/** Shape of a single game in Lichess's `/api/games/user/{username}` NDJSON response. */
export interface LichessGameRecord {
  id?: string;
  rated?: boolean;
  variant?: string;
  speed?: string;
  status?: string;
  createdAt?: number;
  lastMoveAt?: number;
  winner?: string;
  opening?: { eco?: string; name?: string };
  clock?: { initial?: number; increment?: number };
  players?: { white?: LichessPlayer; black?: LichessPlayer };
  pgn?: string;
}

const GAME_ID_PATTERN = /^[A-Za-z0-9]{4,32}$/;
const ABORTED_STATUSES = new Set(['aborted', 'nostart', 'created', 'started']);
const DRAW_STATUSES = new Set(['stalemate', 'draw', 'insufficientmaterial', 'variantdraw']);

function extractPgnHeader(pgn: string, name: string): string | null {
  const match = new RegExp(`^\\[${name}\\s+"([^"]*)"\\]`, 'm').exec(pgn);
  return match?.[1] ?? null;
}

function nonEmpty(value: string | null | undefined): string | null {
  const trimmed = value?.trim() ?? '';
  return trimmed === '' ? null : trimmed;
}

function resolveGameResult(record: LichessGameRecord, pgn: string): GameResult | null {
  if (record.winner === 'white') return '1-0';
  if (record.winner === 'black') return '0-1';
  const header = extractPgnHeader(pgn, 'Result');
  if (header === '1-0' || header === '0-1' || header === '1/2-1/2') return header;
  const status = typeof record.status === 'string' ? record.status.toLowerCase() : '';
  if (DRAW_STATUSES.has(status)) return '1/2-1/2';
  return null;
}

function resolveUserColor(
  players: LichessGameRecord['players'],
  username: string,
): UserColor | null {
  const matches = (player: LichessPlayer | undefined): boolean => {
    const id = player?.user?.id?.toLowerCase();
    const name = player?.user?.name?.toLowerCase();
    return id === username || name === username;
  };
  if (matches(players?.white)) return 'white';
  if (matches(players?.black)) return 'black';
  return null;
}

function resolveUserOutcome(result: GameResult, userColor: UserColor): GameOutcome {
  if (result === '1/2-1/2') return 'draw';
  if ((result === '1-0' && userColor === 'white') || (result === '0-1' && userColor === 'black')) {
    return 'win';
  }
  return 'loss';
}

function mapPlayer(
  player: LichessPlayer | undefined,
  side: UserColor,
  result: GameResult,
): GamePlayer {
  const name = nonEmpty(player?.user?.name) ?? t('import.mappers.unknownPlayer');
  const rating = player?.rating;
  let outcome: string;
  if (result === '1/2-1/2') {
    outcome = 'draw';
  } else {
    const sideWon = (result === '1-0') === (side === 'white');
    outcome = sideWon ? 'win' : 'loss';
  }
  return {
    username: name,
    rating: typeof rating === 'number' && Number.isFinite(rating) ? rating : null,
    result: outcome,
  };
}

export function normalizeLichessTimeClass(speed: unknown): TimeClass {
  switch (typeof speed === 'string' ? speed.toLowerCase() : '') {
    case 'ultrabullet':
    case 'bullet':
      return 'bullet';
    case 'blitz':
      return 'blitz';
    case 'rapid':
    case 'classical':
      return 'rapid';
    case 'correspondence':
      return 'daily';
    default:
      return 'unknown';
  }
}

function resolveTimeControl(record: LichessGameRecord, pgn: string): string {
  const initial = record.clock?.initial;
  const increment = record.clock?.increment;
  if (
    typeof initial === 'number' &&
    Number.isFinite(initial) &&
    initial >= 0 &&
    typeof increment === 'number' &&
    Number.isFinite(increment) &&
    increment >= 0
  ) {
    return increment > 0 ? `${initial}+${increment}` : String(initial);
  }
  return nonEmpty(extractPgnHeader(pgn, 'TimeControl')) ?? '';
}

export function mapLichessGame(
  record: LichessGameRecord,
  rawUsername: string,
  importedAt: number = Date.now(),
): GameEntity | null {
  if (!record || typeof record !== 'object') return null;

  const variant = typeof record.variant === 'string' ? record.variant.toLowerCase() : 'standard';
  if (variant !== 'standard') return null;

  const status = typeof record.status === 'string' ? record.status.toLowerCase() : '';
  if (ABORTED_STATUSES.has(status)) return null;

  const id = typeof record.id === 'string' ? record.id.trim() : '';
  if (!GAME_ID_PATTERN.test(id)) return null;

  if (typeof record.pgn !== 'string' || record.pgn.trim() === '') return null;

  const username = normalizeUsername(rawUsername);
  const userColor = resolveUserColor(record.players, username);
  if (!userColor) return null;

  const result = resolveGameResult(record, record.pgn);
  if (!result) return null;

  const white = record.players?.white;
  const black = record.players?.black;
  if (!white?.user?.name || !black?.user?.name) return null;

  const endMs =
    typeof record.lastMoveAt === 'number' && Number.isFinite(record.lastMoveAt)
      ? record.lastMoveAt
      : typeof record.createdAt === 'number' && Number.isFinite(record.createdAt)
        ? record.createdAt
        : 0;

  const opening =
    nonEmpty(record.opening?.name) ?? nonEmpty(extractPgnHeader(record.pgn, 'Opening'));
  const eco = nonEmpty(record.opening?.eco) ?? nonEmpty(extractPgnHeader(record.pgn, 'ECO'));

  return {
    id: `lichess:${id}`,
    source: 'lichess',
    url: `https://lichess.org/${id}`,
    username,
    userColor,
    white: mapPlayer(white, 'white', result),
    black: mapPlayer(black, 'black', result),
    result,
    userOutcome: resolveUserOutcome(result, userColor),
    timeClass: normalizeLichessTimeClass(record.speed),
    timeControl: resolveTimeControl(record, record.pgn),
    rated: record.rated === true,
    endTime: endMs > 0 ? Math.floor(endMs / 1000) : 0,
    opening,
    eco,
    pgn: record.pgn,
    importedAt,
    analysisStatus: 'pending',
  };
}

export function mapLichessGames(
  records: unknown[],
  username: string,
  importedAt: number = Date.now(),
): MappedGames {
  const games: GameEntity[] = [];
  let skipped = 0;

  for (const record of records) {
    const mapped =
      record && typeof record === 'object'
        ? mapLichessGame(record as LichessGameRecord, username, importedAt)
        : null;
    if (mapped) {
      games.push(mapped);
    } else {
      skipped += 1;
    }
  }

  return { games, skipped };
}
