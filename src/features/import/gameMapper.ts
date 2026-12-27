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

export interface ChesscomPlayer {
  username?: string;
  rating?: number;
  result?: string;
}

/** Shape of a single game in chess.com's public monthly archive response. */
export interface ChesscomGameRecord {
  url?: string;
  pgn?: string;
  time_control?: string;
  end_time?: number;
  rated?: boolean;
  uuid?: string;
  time_class?: string;
  rules?: string;
  initial_setup?: boolean;
  fen?: string;
  eco?: string;
  white?: ChesscomPlayer;
  black?: ChesscomPlayer;
}

export interface MappedGames {
  games: GameEntity[];
  skipped: number;
}

const TIME_CLASSES = new Set<TimeClass>(['bullet', 'blitz', 'rapid', 'daily']);

export function normalizeTimeClass(value: unknown): TimeClass {
  return typeof value === 'string' && TIME_CLASSES.has(value as TimeClass)
    ? (value as TimeClass)
    : 'unknown';
}

export function detectUserColor(
  record: Pick<ChesscomGameRecord, 'white' | 'black'>,
  username: string,
): UserColor | null {
  const user = normalizeUsername(username);
  const white = record.white?.username?.toLowerCase();
  const black = record.black?.username?.toLowerCase();
  if (white === user) return 'white';
  if (black === user) return 'black';
  return null;
}

function resolveResult(whiteResult: string, blackResult: string): GameResult {
  if (whiteResult === 'win') return '1-0';
  if (blackResult === 'win') return '0-1';
  return '1/2-1/2';
}

function resolveUserOutcome(result: GameResult, userColor: UserColor): GameOutcome {
  if (result === '1/2-1/2') return 'draw';
  if ((result === '1-0' && userColor === 'white') || (result === '0-1' && userColor === 'black')) {
    return 'win';
  }
  return 'loss';
}

function mapPlayer(player: ChesscomPlayer | undefined): GamePlayer {
  const rating = player?.rating;
  return {
    username:
      typeof player?.username === 'string' ? player.username : t('import.mappers.unknownPlayer'),
    rating: typeof rating === 'number' && Number.isFinite(rating) ? rating : null,
    result: typeof player?.result === 'string' ? player.result : '',
  };
}

function extractPgnHeader(pgn: string, name: string): string | null {
  const match = new RegExp(`^\\[${name}\\s+"([^"]*)"\\]`, 'm').exec(pgn);
  return match?.[1] ?? null;
}

function openingFromUrl(value: string): string | null {
  try {
    const url = new URL(value);
    if (
      url.protocol !== 'https:' ||
      (url.hostname !== 'chess.com' && !url.hostname.endsWith('.chess.com'))
    ) {
      return null;
    }
    const segment = url.pathname.split('/').filter(Boolean).at(-1);
    if (!segment) return null;
    const opening = decodeURIComponent(segment).replace(/-+/g, ' ').trim();
    return opening === '' ? null : opening;
  } catch {
    return null;
  }
}

export function mapChesscomGame(
  record: ChesscomGameRecord,
  rawUsername: string,
  importedAt: number = Date.now(),
): GameEntity | null {
  if (!record || typeof record !== 'object') return null;

  const rules = typeof record.rules === 'string' ? record.rules.toLowerCase() : 'chess';
  if (rules !== 'chess' || record.initial_setup === true) return null;

  const white = record.white;
  const black = record.black;
  if (typeof white?.username !== 'string' || typeof black?.username !== 'string') return null;
  if (typeof record.pgn !== 'string' || record.pgn.trim() === '') return null;

  const username = normalizeUsername(rawUsername);
  const userColor = detectUserColor(record, username);
  if (!userColor) return null;

  const id =
    typeof record.uuid === 'string' && record.uuid.trim() !== ''
      ? record.uuid.trim()
      : typeof record.url === 'string' && record.url.trim() !== ''
        ? record.url.trim()
        : null;
  if (!id) return null;

  const result = resolveResult(white.result ?? '', black.result ?? '');
  const userOutcome = resolveUserOutcome(result, userColor);
  const ecoHeader = extractPgnHeader(record.pgn, 'ECO');
  const ecoUrlHeader = extractPgnHeader(record.pgn, 'ECOUrl');
  const openingHeader = extractPgnHeader(record.pgn, 'Opening');
  const ecoUrl = typeof record.eco === 'string' && record.eco !== '' ? record.eco : ecoUrlHeader;
  const opening =
    (ecoUrl ? openingFromUrl(ecoUrl) : null) ??
    (openingHeader && openingHeader.trim() !== '' ? openingHeader.trim() : null);

  return {
    id,
    source: 'chesscom',
    url: typeof record.url === 'string' ? record.url : '',
    username,
    userColor,
    white: mapPlayer(white),
    black: mapPlayer(black),
    result,
    userOutcome,
    timeClass: normalizeTimeClass(record.time_class),
    timeControl: typeof record.time_control === 'string' ? record.time_control : '',
    rated: record.rated === true,
    endTime:
      typeof record.end_time === 'number' && Number.isFinite(record.end_time) ? record.end_time : 0,
    opening,
    eco: ecoHeader && ecoHeader.trim() !== '' ? ecoHeader.trim() : null,
    pgn: record.pgn,
    importedAt,
    analysisStatus: 'pending',
  };
}

export function mapChesscomGames(
  records: unknown[],
  username: string,
  importedAt: number = Date.now(),
): MappedGames {
  const games: GameEntity[] = [];
  let skipped = 0;

  for (const record of records) {
    const mapped =
      record && typeof record === 'object'
        ? mapChesscomGame(record as ChesscomGameRecord, username, importedAt)
        : null;
    if (mapped) {
      games.push(mapped);
    } else {
      skipped += 1;
    }
  }

  return { games, skipped };
}
