import { Chess } from 'chess.js';
import {
  db as defaultDb,
  type ChessShinpoDB,
  type GameEntity,
  type GameOutcome,
  type GamePlayer,
  type GameResult,
  type TimeClass,
  type UserColor,
} from '../../db/database';
import { getLibraryGameCount, normalizeUsername, upsertGames } from '../../db/repositories';
import { t } from '../../i18n';
import { throwIfAborted } from '../../lib/abort';
import type { MappedGames } from './gameMapper';

export const MAX_PGN_BYTES = 5 * 1024 * 1024;
export const MAX_PGN_GAMES = 1000;

export class PgnImportError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PgnImportError';
  }
}

export interface PgnMapOptions {
  username?: string;
  fallbackColor?: UserColor;
  importedAt?: number;
}

export interface PgnImportOptions extends PgnMapOptions {
  db?: ChessShinpoDB;
  signal?: AbortSignal;
}

export interface PgnImportResult {
  imported: number;
  skipped: number;
  totalGames: number;
}

const HEADER_LINE_PATTERN = /^\[[A-Za-z0-9_]+\s+"(?:[^"\\]|\\.)*"\]$/;
const HEADER_CAPTURE_PATTERN = /^\[([A-Za-z0-9_]+)\s+"((?:[^"\\]|\\.)*)"\]$/;
const SAFE_SITE_DOMAINS = ['lichess.org', 'chess.com'];
const DATE_PATTERN = /^(\d{4})\.(\d{2})\.(\d{2})$/;
const TIME_PATTERN = /^(\d{2}):(\d{2}):(\d{2})$/;
const TIME_CONTROL_PATTERN = /^(\d+)(?:\+(\d+))?$/;

function parsePgnHeaders(chunk: string): Record<string, string> {
  const headers: Record<string, string> = {};
  for (const line of chunk.split('\n')) {
    const match = HEADER_CAPTURE_PATTERN.exec(line.trim());
    if (match?.[1] !== undefined && match[2] !== undefined) {
      headers[match[1]] = match[2].replace(/\\(["\\])/g, '$1');
    }
  }
  return headers;
}

function header(headers: Record<string, string>, name: string): string {
  const lower = name.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === lower) return value;
  }
  return '';
}

function nonEmpty(value: string): string | null {
  const trimmed = value.trim();
  return trimmed === '' || trimmed === '-' || trimmed === '?' ? null : trimmed;
}

/** Splits a single or multi-game PGN text into individual game chunks. */
export function splitPgnGames(raw: string, maxGames: number = Infinity): string[] {
  const text = raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const games: string[] = [];
  let current: string[] = [];
  let hasMoves = false;

  const flush = () => {
    const chunk = current.join('\n').trim();
    if (chunk !== '') {
      if (games.length >= maxGames) {
        throw new PgnImportError(t('import.validation.pgnTooManyGames', { max: maxGames }));
      }
      games.push(chunk);
    }
    current = [];
    hasMoves = false;
  };

  for (const line of text.split('\n')) {
    const trimmed = line.trim();
    const isHeader = HEADER_LINE_PATTERN.test(trimmed);
    if (isHeader && hasMoves) flush();
    if (!isHeader && trimmed !== '') hasMoves = true;
    if (isHeader || hasMoves || current.length > 0) current.push(line);
  }
  flush();
  return games;
}

function isGameResult(value: string): value is GameResult {
  return value === '1-0' || value === '0-1' || value === '1/2-1/2';
}

function resolveUserColor(
  headers: Record<string, string>,
  username: string,
  fallback: UserColor,
): UserColor {
  if (username !== '') {
    const white = header(headers, 'White').trim().toLowerCase();
    const black = header(headers, 'Black').trim().toLowerCase();
    if (white === username) return 'white';
    if (black === username) return 'black';
  }
  return fallback;
}

function resolveUserOutcome(result: GameResult, userColor: UserColor): GameOutcome {
  if (result === '1/2-1/2') return 'draw';
  if ((result === '1-0' && userColor === 'white') || (result === '0-1' && userColor === 'black')) {
    return 'win';
  }
  return 'loss';
}

function parseRating(value: string): number | null {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const rating = Number(trimmed);
  return Number.isFinite(rating) ? rating : null;
}

function mapPlayer(
  name: string,
  rating: number | null,
  result: GameResult,
  side: UserColor,
): GamePlayer {
  const outcome =
    result === '1/2-1/2' ? 'draw' : (result === '1-0') === (side === 'white') ? 'win' : 'loss';
  return { username: name.trim(), rating, result: outcome };
}

function parseEndTime(headers: Record<string, string>): number {
  const dateHeader = header(headers, 'UTCDate').trim() || header(headers, 'Date').trim();
  const match = DATE_PATTERN.exec(dateHeader);
  if (!match) return 0;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return 0;

  let hours = 0;
  let minutes = 0;
  let seconds = 0;
  let hasTime = false;
  const timeMatch = TIME_PATTERN.exec(header(headers, 'UTCTime').trim());
  if (timeMatch) {
    hours = Number(timeMatch[1]);
    minutes = Number(timeMatch[2]);
    seconds = Number(timeMatch[3]);
    if (hours <= 23 && minutes <= 59 && seconds <= 59) {
      hasTime = true;
    }
  }

  if (hasTime) {
    const ms = Date.UTC(year, month - 1, day, hours, minutes, seconds);
    if (!Number.isFinite(ms)) return 0;
    const date = new Date(ms);
    if (
      date.getUTCFullYear() !== year ||
      date.getUTCMonth() !== month - 1 ||
      date.getUTCDate() !== day
    ) {
      return 0;
    }
    return Math.floor(ms / 1000);
  }

  // Date-only headers carry no timezone; anchor them at local noon so local
  // formatting shows the same calendar day in negative and positive offsets.
  const date = new Date(year, month - 1, day, 12, 0, 0);
  if (!Number.isFinite(date.getTime())) return 0;
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return 0;
  }
  return Math.floor(date.getTime() / 1000);
}

function timeClassFromEvent(event: string): TimeClass {
  const value = event.toLowerCase();
  if (value.includes('correspondence') || value.includes('daily')) return 'daily';
  if (value.includes('bullet')) return 'bullet';
  if (value.includes('blitz')) return 'blitz';
  if (value.includes('rapid') || value.includes('classical')) return 'rapid';
  return 'unknown';
}

function inferTimeClass(timeControl: string, event: string): TimeClass {
  const value = timeControl.trim();
  if (value.includes('/')) return 'daily';
  const match = TIME_CONTROL_PATTERN.exec(value);
  if (match) {
    const base = Number(match[1]);
    if (Number.isFinite(base)) {
      if (base < 180) return 'bullet';
      if (base < 600) return 'blitz';
      return 'rapid';
    }
  }
  return timeClassFromEvent(event);
}

function safeSiteUrl(site: string): string {
  try {
    const parsed = new URL(site);
    if (parsed.protocol !== 'https:' || parsed.username !== '' || parsed.password !== '') return '';
    const hostname = parsed.hostname.toLowerCase();
    const allowed = SAFE_SITE_DOMAINS.some(
      (domain) => hostname === domain || hostname.endsWith(`.${domain}`),
    );
    return allowed ? parsed.toString() : '';
  } catch {
    return '';
  }
}

function hashPgn(pgn: string): string {
  const bytes = new TextEncoder().encode(pgn);
  let hash = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  const mask = 0xffffffffffffffffn;
  for (const byte of bytes) {
    hash ^= BigInt(byte);
    hash = (hash * prime) & mask;
  }
  return hash.toString(16).padStart(16, '0');
}

function mapGame(
  chunk: string,
  headers: Record<string, string>,
  username: string,
  fallbackColor: UserColor,
  importedAt: number,
): GameEntity | null {
  const variant = header(headers, 'Variant').trim().toLowerCase();
  if (variant !== '' && variant !== 'standard' && variant !== 'chess') return null;
  if (header(headers, 'SetUp').trim() === '1' || header(headers, 'FEN').trim() !== '') return null;

  const whiteName = header(headers, 'White').trim();
  const blackName = header(headers, 'Black').trim();
  if (whiteName === '' || blackName === '') return null;

  const result = header(headers, 'Result').trim();
  if (!isGameResult(result)) return null;

  const userColor = resolveUserColor(headers, username, fallbackColor);
  const timeControl = nonEmpty(header(headers, 'TimeControl')) ?? '';
  const event = header(headers, 'Event');

  return {
    id: `pgn:${hashPgn(chunk)}`,
    source: 'pgn',
    url: safeSiteUrl(header(headers, 'Site').trim()),
    username: username === '' ? 'pgn' : username,
    userColor,
    white: mapPlayer(whiteName, parseRating(header(headers, 'WhiteElo')), result, 'white'),
    black: mapPlayer(blackName, parseRating(header(headers, 'BlackElo')), result, 'black'),
    result,
    userOutcome: resolveUserOutcome(result, userColor),
    timeClass: inferTimeClass(timeControl, event),
    timeControl,
    rated: /\brated\b/i.test(event),
    endTime: parseEndTime(headers),
    opening: nonEmpty(header(headers, 'Opening')),
    eco: nonEmpty(header(headers, 'ECO')),
    pgn: chunk,
    importedAt,
    analysisStatus: 'pending',
  };
}

/** Parses and maps PGN text without writing to the database. */
export function mapPgnGames(raw: string, options: PgnMapOptions = {}): MappedGames {
  if (raw.replace(/^\uFEFF/, '').trim() === '') {
    throw new PgnImportError(t('import.validation.pgnEmpty'));
  }
  if (new TextEncoder().encode(raw).byteLength > MAX_PGN_BYTES) {
    throw new PgnImportError(t('import.validation.pgnTooLarge'));
  }
  const chunks = splitPgnGames(raw, MAX_PGN_GAMES);

  const username = normalizeUsername(options.username ?? '');
  const fallbackColor = options.fallbackColor ?? 'white';
  const importedAt = options.importedAt ?? Date.now();
  const games: GameEntity[] = [];
  const seenIds = new Set<string>();
  let skipped = 0;

  for (const chunk of chunks) {
    const chess = new Chess();
    try {
      chess.loadPgn(chunk, { strict: false });
      if (chess.history().length === 0) {
        skipped += 1;
        continue;
      }
    } catch {
      skipped += 1;
      continue;
    }
    const mapped = mapGame(chunk, parsePgnHeaders(chunk), username, fallbackColor, importedAt);
    if (mapped) {
      if (!seenIds.has(mapped.id)) {
        seenIds.add(mapped.id);
        games.push(mapped);
      }
    } else {
      skipped += 1;
    }
  }

  return { games, skipped };
}

export async function importPgnGames(
  raw: string,
  options: PgnImportOptions = {},
): Promise<PgnImportResult> {
  throwIfAborted(options.signal);
  const importedAt = options.importedAt ?? Date.now();
  const { games, skipped } = mapPgnGames(raw, {
    username: options.username,
    fallbackColor: options.fallbackColor,
    importedAt,
  });
  throwIfAborted(options.signal);
  await upsertGames(games, options.db ?? defaultDb);
  const totalGames = await getLibraryGameCount(options.db ?? defaultDb);
  return { imported: games.length, skipped, totalGames };
}

function readFileText(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new PgnImportError(t('import.validation.pgnReadFailed')));
    reader.readAsText(file);
  });
}

export async function importPgnFile(
  file: File,
  options: PgnImportOptions = {},
): Promise<PgnImportResult> {
  if (file.size > MAX_PGN_BYTES) {
    throw new PgnImportError(t('import.validation.pgnTooLarge'));
  }
  throwIfAborted(options.signal);
  const text = await readFileText(file);
  throwIfAborted(options.signal);
  return importPgnGames(text, options);
}
