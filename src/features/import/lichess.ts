import { isAbortError, throwIfAborted } from '../../lib/abort';
import type { LichessGameRecord } from './lichessMapper';

export { isAbortError, throwIfAborted };

export const LICHESS_PROXY_BASE = '/api/lichess';
export const LICHESS_SYNC_MAX_GAMES = 1000;

export type LichessErrorCode =
  'not_found' | 'rate_limited' | 'http_error' | 'network' | 'invalid_response';

export class LichessApiError extends Error {
  readonly code: LichessErrorCode;
  readonly status?: number;

  constructor(code: LichessErrorCode, message: string, status?: number) {
    super(message);
    this.name = 'LichessApiError';
    this.code = code;
    this.status = status;
  }
}

export interface LichessRequestOptions {
  fetchImpl?: typeof fetch;
  signal?: AbortSignal;
  maxRetries?: number;
  retryDelayMs?: number;
}

export interface LichessFetchOptions extends LichessRequestOptions {
  since?: number;
  until?: number;
  max?: number;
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

function parseNdjson(body: string): LichessGameRecord[] {
  const records: LichessGameRecord[] = [];
  for (const rawLine of body.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line === '') continue;
    let parsed: unknown;
    try {
      parsed = JSON.parse(line);
    } catch {
      throw new LichessApiError('invalid_response', 'Lichess returned an unexpected response.');
    }
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      throw new LichessApiError('invalid_response', 'Lichess returned an unexpected response.');
    }
    records.push(parsed as LichessGameRecord);
  }
  return records;
}

async function requestGames(
  url: string,
  options: LichessRequestOptions = {},
): Promise<LichessGameRecord[]> {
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
        headers: { Accept: 'application/x-ndjson' },
        signal,
      });
    } catch (error) {
      if (isAbortError(error)) throw error;
      if (attempt < maxRetries) {
        await wait(retryDelayMs * 2 ** attempt, signal);
        attempt += 1;
        continue;
      }
      throw new LichessApiError('network', 'Could not reach Lichess.');
    }

    if (response.status === 429 && attempt < maxRetries) {
      await wait(retryAfterDelay(response, retryDelayMs * 2 ** attempt), signal);
      attempt += 1;
      continue;
    }

    if (!response.ok) {
      if (response.status === 404) {
        throw new LichessApiError('not_found', 'Lichess user not found.', 404);
      }
      if (response.status === 429) {
        throw new LichessApiError('rate_limited', 'Lichess is rate limiting requests.', 429);
      }
      throw new LichessApiError(
        'http_error',
        `Lichess request failed with HTTP ${response.status}.`,
        response.status,
      );
    }

    let body: string;
    try {
      body = await response.text();
    } catch (error) {
      if (isAbortError(error)) throw error;
      throw new LichessApiError('invalid_response', 'Lichess returned an unexpected response.');
    }
    return parseNdjson(body);
  }
}

export async function fetchLichessGames(
  username: string,
  options: LichessFetchOptions = {},
): Promise<LichessGameRecord[]> {
  const { since, until, max, ...requestOptions } = options;
  const normalized = username.trim().toLowerCase();
  const params = new URLSearchParams();
  if (typeof since === 'number' && Number.isFinite(since)) params.set('since', String(since));
  if (typeof until === 'number' && Number.isFinite(until)) params.set('until', String(until));
  if (typeof max === 'number' && Number.isFinite(max)) params.set('max', String(max));
  const query = params.toString();
  const url = `${LICHESS_PROXY_BASE}/games/user/${encodeURIComponent(normalized)}${query ? `?${query}` : ''}`;
  return requestGames(url, requestOptions);
}

export function describeLichessError(error: unknown): string {
  if (error instanceof LichessApiError) {
    switch (error.code) {
      case 'not_found':
        return "We couldn't find that Lichess username. Check the spelling and try again.";
      case 'rate_limited':
        return 'Lichess is rate limiting requests right now. Wait a minute and try again.';
      case 'network':
        return "Couldn't reach Lichess. Check your connection and try again.";
      case 'http_error':
        return `Lichess returned an error${error.status ? ` (HTTP ${error.status})` : ''}. Please try again.`;
      case 'invalid_response':
        return 'Lichess returned an unexpected response. Please try again later.';
    }
  }
  return 'Sync failed. Please try again.';
}

/** Whether retrying the same request could succeed (e.g. not a bad username). */
export function isRetryableLichessError(error: unknown): boolean {
  if (!(error instanceof LichessApiError)) return true;
  return error.code === 'rate_limited' || error.code === 'network' || error.code === 'http_error';
}
