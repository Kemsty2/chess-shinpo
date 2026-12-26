import { isAbortError, throwIfAborted } from '../../lib/abort';
import type { ChesscomGameRecord } from './gameMapper';

export { isAbortError, throwIfAborted };

export const CHESSCOM_PROXY_BASE = '/api/chesscom';

const PROXY_ARCHIVE_PATTERN =
  /^\/api\/chesscom\/player\/([A-Za-z0-9_-]{2,30})\/games\/(\d{4})\/(\d{2})$/;

export type ChesscomErrorCode =
  'not_found' | 'rate_limited' | 'http_error' | 'network' | 'invalid_response' | 'unsafe_url';

export class ChesscomApiError extends Error {
  readonly code: ChesscomErrorCode;
  readonly status?: number;

  constructor(code: ChesscomErrorCode, message: string, status?: number) {
    super(message);
    this.name = 'ChesscomApiError';
    this.code = code;
    this.status = status;
  }
}

export interface RequestOptions {
  fetchImpl?: typeof fetch;
  signal?: AbortSignal;
  maxRetries?: number;
  retryDelayMs?: number;
}

const DEFAULT_MAX_RETRIES = 2;
const DEFAULT_RETRY_DELAY_MS = 1000;
const MAX_RETRY_DELAY_MS = 10_000;

function wait(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('The operation was aborted.', 'AbortError'));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException('The operation was aborted.', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function retryAfterDelay(response: Response, fallbackMs: number): number {
  const header = response.headers.get('retry-after');
  if (!header) return fallbackMs;
  const seconds = Number(header);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.min(seconds * 1000, MAX_RETRY_DELAY_MS);
  }
  return fallbackMs;
}

async function requestJson<T>(url: string, options: RequestOptions = {}): Promise<T> {
  const {
    fetchImpl = fetch,
    signal,
    maxRetries = DEFAULT_MAX_RETRIES,
    retryDelayMs = DEFAULT_RETRY_DELAY_MS,
  } = options;

  let attempt = 0;
  for (;;) {
    throwIfAborted(signal);
    let response: Response;
    try {
      response = await fetchImpl(url, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal,
      });
    } catch (error) {
      if (isAbortError(error)) throw error;
      if (attempt < maxRetries) {
        await wait(retryDelayMs * 2 ** attempt, signal);
        attempt += 1;
        continue;
      }
      throw new ChesscomApiError('network', 'Could not reach chess.com.');
    }

    if (response.status === 429 && attempt < maxRetries) {
      await wait(retryAfterDelay(response, retryDelayMs * 2 ** attempt), signal);
      attempt += 1;
      continue;
    }

    if (!response.ok) {
      if (response.status === 404) {
        throw new ChesscomApiError('not_found', 'Chess.com user or resource not found.', 404);
      }
      if (response.status === 429) {
        throw new ChesscomApiError('rate_limited', 'Chess.com is rate limiting requests.', 429);
      }
      throw new ChesscomApiError(
        'http_error',
        `Chess.com request failed with HTTP ${response.status}.`,
        response.status,
      );
    }

    try {
      return (await response.json()) as T;
    } catch {
      throw new ChesscomApiError('invalid_response', 'Chess.com returned an unexpected response.');
    }
  }
}

export function assertChesscomArchiveUrl(url: string, username: string): void {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new ChesscomApiError('unsafe_url', 'Chess.com returned an unexpected archive URL.');
  }

  const normalized = username.trim().toLowerCase();
  const expectedPrefix = `/pub/player/${encodeURIComponent(normalized).toLowerCase()}/games/`;
  if (
    parsed.protocol !== 'https:' ||
    parsed.hostname !== 'api.chess.com' ||
    parsed.username !== '' ||
    parsed.password !== '' ||
    !parsed.pathname.toLowerCase().startsWith(expectedPrefix)
  ) {
    throw new ChesscomApiError('unsafe_url', 'Chess.com returned an unexpected archive URL.');
  }
}

/** Converts a validated absolute chess.com archive URL into its same-origin proxy path. */
export function toProxyArchiveUrl(archiveUrl: string, username: string): string {
  assertChesscomArchiveUrl(archiveUrl, username);
  const parsed = new URL(archiveUrl);
  return `${CHESSCOM_PROXY_BASE}${parsed.pathname.replace(/^\/pub/, '')}`;
}

export function assertProxyArchiveUrl(proxyUrl: string, username: string): void {
  const normalized = username.trim().toLowerCase();
  const match = PROXY_ARCHIVE_PATTERN.exec(proxyUrl);
  const month = match?.[3] ? Number(match[3]) : Number.NaN;
  if (
    !match ||
    match[1]?.toLowerCase() !== normalized ||
    !Number.isInteger(month) ||
    month < 1 ||
    month > 12
  ) {
    throw new ChesscomApiError('unsafe_url', 'Chess.com returned an unexpected archive URL.');
  }
}

export async function fetchArchives(
  username: string,
  options: RequestOptions = {},
): Promise<string[]> {
  const normalized = username.trim().toLowerCase();
  const url = `${CHESSCOM_PROXY_BASE}/player/${encodeURIComponent(normalized)}/games/archives`;
  const body = await requestJson<{ archives?: unknown }>(url, options);
  if (
    !body ||
    !Array.isArray(body.archives) ||
    !body.archives.every((item) => typeof item === 'string')
  ) {
    throw new ChesscomApiError('invalid_response', 'Chess.com returned an unexpected response.');
  }

  const archives = body.archives as string[];
  return archives.map((archive) => toProxyArchiveUrl(archive, normalized));
}

export async function fetchMonthlyGames(
  archiveUrl: string,
  username: string,
  options: RequestOptions = {},
): Promise<ChesscomGameRecord[]> {
  assertProxyArchiveUrl(archiveUrl, username);
  const body = await requestJson<{ games?: unknown }>(archiveUrl, options);
  if (!body || !Array.isArray(body.games)) {
    throw new ChesscomApiError('invalid_response', 'Chess.com returned an unexpected response.');
  }
  return body.games.filter(
    (game): game is ChesscomGameRecord => typeof game === 'object' && game !== null,
  );
}

export function describeSyncError(error: unknown): string {
  if (error instanceof ChesscomApiError) {
    switch (error.code) {
      case 'not_found':
        return "We couldn't find that chess.com username. Check the spelling and try again.";
      case 'rate_limited':
        return 'chess.com is rate limiting requests right now. Wait a minute and try again.';
      case 'network':
        return "Couldn't reach chess.com. Check your connection and try again.";
      case 'http_error':
        return `chess.com returned an error${error.status ? ` (HTTP ${error.status})` : ''}. Please try again.`;
      case 'invalid_response':
      case 'unsafe_url':
        return 'chess.com returned an unexpected response. Please try again later.';
    }
  }
  return 'Sync failed. Please try again.';
}

/** Whether retrying the same request could succeed (e.g. not a bad username). */
export function isRetryableSyncError(error: unknown): boolean {
  if (!(error instanceof ChesscomApiError)) return true;
  return error.code === 'rate_limited' || error.code === 'network' || error.code === 'http_error';
}
