import { describe, expect, it, vi } from 'vitest';
import {
  ARCHIVES,
  ARCHIVE_DEC,
  MONTH_RECORDS,
  PROXY_ARCHIVES,
  PROXY_ARCHIVE_DEC,
  PROXY_ARCHIVES_URL,
  USERNAME,
  createFetchMock,
  fakeResponse,
} from '../../test/fixtures/chesscom';
import {
  ChesscomApiError,
  assertChesscomArchiveUrl,
  assertProxyArchiveUrl,
  describeSyncError,
  fetchArchives,
  fetchMonthlyGames,
  isAbortError,
  throwIfAborted,
  toProxyArchiveUrl,
} from './chesscom';

const ARCHIVES_URL = PROXY_ARCHIVES_URL;

function abortError(): Error {
  const error = new Error('The operation was aborted.');
  error.name = 'AbortError';
  return error;
}

describe('archive URL validation', () => {
  it('accepts chess.com archive URLs for the requested user', () => {
    expect(() => assertChesscomArchiveUrl(ARCHIVE_DEC, 'AlexMorgan')).not.toThrow();
    expect(() =>
      assertChesscomArchiveUrl(
        'https://api.chess.com/pub/player/alexmorgan/games/2026/12',
        'alexmorgan',
      ),
    ).not.toThrow();
  });

  it.each([
    'not a url',
    'http://api.chess.com/pub/player/alexmorgan/games/2026/12',
    'https://evil.example/pub/player/alexmorgan/games/2026/12',
    'https://api.chess.com/pub/player/someoneelse/games/2026/12',
    'https://user:pass@api.chess.com/pub/player/alexmorgan/games/2026/12',
    'https://api.chess.com.evil.example/pub/player/alexmorgan/games/2026/12',
  ])('rejects unsafe upstream URL %s', (url) => {
    expect(() => assertChesscomArchiveUrl(url, 'alexmorgan')).toThrow(ChesscomApiError);
    try {
      assertChesscomArchiveUrl(url, 'alexmorgan');
    } catch (error) {
      expect((error as ChesscomApiError).code).toBe('unsafe_url');
    }
  });

  it('converts upstream archive URLs into same-origin proxy paths', () => {
    expect(toProxyArchiveUrl(ARCHIVE_DEC, 'AlexMorgan')).toBe(PROXY_ARCHIVE_DEC);
    expect(() =>
      toProxyArchiveUrl('https://evil.example/pub/player/alexmorgan/games/2026/12', USERNAME),
    ).toThrow(ChesscomApiError);
  });

  it('accepts only matching proxy archive paths', () => {
    expect(() => assertProxyArchiveUrl(PROXY_ARCHIVE_DEC, 'AlexMorgan')).not.toThrow();
    expect(() => assertProxyArchiveUrl(PROXY_ARCHIVE_DEC, USERNAME)).not.toThrow();
  });

  it.each([
    'https://api.chess.com/pub/player/alexmorgan/games/2026/12',
    '/api/chesscom/player/alexmorgan/games/archives',
    '/api/chesscom/player/someoneelse/games/2026/12',
    '/api/chesscom/player/alexmorgan/games/2026/13',
    '/api/chesscom/player/alexmorgan/games/2026/00',
    '/api/chesscom/player/alexmorgan/games/2026/12?x=1',
    '/api/chesscom/player/alexmorgan/games/2026/12/extra',
    '/api/chesscom/player/alexmorgan/games/abcd/12',
  ])('rejects unsafe proxy archive URL %s', (url) => {
    expect(() => assertProxyArchiveUrl(url, 'alexmorgan')).toThrow(
      expect.objectContaining({ code: 'unsafe_url' }),
    );
  });
});

describe('fetchArchives', () => {
  it('requests the proxy archives endpoint and returns proxy archive paths', async () => {
    const fetchImpl = createFetchMock((url) => {
      expect(url).toBe(ARCHIVES_URL);
      return fakeResponse({ archives: ARCHIVES });
    });

    const archives = await fetchArchives(' AlexMorgan ', { fetchImpl });
    expect(archives).toEqual(PROXY_ARCHIVES);
    expect(fetchImpl).toHaveBeenCalledWith(
      ARCHIVES_URL,
      expect.objectContaining({
        method: 'GET',
        headers: { Accept: 'application/json' },
      }),
    );
  });

  it.each([[{}], [{ archives: 'nope' }], [{ archives: [123] }], [null]])(
    'rejects an unexpected archives payload %j',
    async (body) => {
      const fetchImpl = createFetchMock(() => fakeResponse(body));
      await expect(fetchArchives(USERNAME, { fetchImpl })).rejects.toMatchObject({
        code: 'invalid_response',
      });
    },
  );

  it('rejects an archive URL pointing somewhere else', async () => {
    const fetchImpl = createFetchMock(() =>
      fakeResponse({ archives: ['https://evil.example/pub/player/alexmorgan/games/2026/12'] }),
    );
    await expect(fetchArchives(USERNAME, { fetchImpl })).rejects.toMatchObject({
      code: 'unsafe_url',
    });
  });

  it('returns an empty list for an account with no archives', async () => {
    const fetchImpl = createFetchMock(() => fakeResponse({ archives: [] }));
    expect(await fetchArchives(USERNAME, { fetchImpl })).toEqual([]);
  });
});

describe('fetchMonthlyGames', () => {
  it('returns object game records from an archive', async () => {
    const fetchImpl = createFetchMock(() => fakeResponse({ games: MONTH_RECORDS }));
    const games = await fetchMonthlyGames(PROXY_ARCHIVE_DEC, USERNAME, { fetchImpl });
    expect(games).toHaveLength(MONTH_RECORDS.length);
  });

  it('filters non-object entries from the games array', async () => {
    const fetchImpl = createFetchMock(() => fakeResponse({ games: [MONTH_RECORDS[0], 'x', null] }));
    const games = await fetchMonthlyGames(PROXY_ARCHIVE_DEC, USERNAME, { fetchImpl });
    expect(games).toEqual([MONTH_RECORDS[0]]);
  });

  it('rejects an invalid games response', async () => {
    const fetchImpl = createFetchMock(() => fakeResponse({ games: 'nope' }));
    await expect(
      fetchMonthlyGames(PROXY_ARCHIVE_DEC, USERNAME, { fetchImpl }),
    ).rejects.toMatchObject({ code: 'invalid_response' });
  });

  it('refuses an unsafe archive URL before fetching', async () => {
    const fetchImpl = createFetchMock(() => fakeResponse({ games: [] }));
    await expect(
      fetchMonthlyGames('/api/chesscom/player/someoneelse/games/2026/12', USERNAME, {
        fetchImpl,
      }),
    ).rejects.toMatchObject({ code: 'unsafe_url' });
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});

describe('request error handling and retries', () => {
  it('maps 404 to not_found', async () => {
    const fetchImpl = createFetchMock(() => fakeResponse({}, 404));
    await expect(fetchArchives(USERNAME, { fetchImpl })).rejects.toMatchObject({
      code: 'not_found',
      status: 404,
    });
  });

  it('maps other HTTP errors to http_error', async () => {
    const fetchImpl = createFetchMock(() => fakeResponse({}, 500));
    await expect(fetchArchives(USERNAME, { fetchImpl })).rejects.toMatchObject({
      code: 'http_error',
      status: 500,
    });
  });

  it('retries a 429 response and respects Retry-After', async () => {
    let calls = 0;
    const fetchImpl = createFetchMock(() => {
      calls += 1;
      if (calls === 1) {
        return fakeResponse({}, 429, { headers: { 'Retry-After': '0' } });
      }
      return fakeResponse({ archives: ARCHIVES });
    });

    await expect(fetchArchives(USERNAME, { fetchImpl, retryDelayMs: 0 })).resolves.toEqual(
      PROXY_ARCHIVES,
    );
    expect(calls).toBe(2);
  });

  it('falls back to exponential delay when Retry-After is not numeric', async () => {
    let calls = 0;
    const fetchImpl = createFetchMock(() => {
      calls += 1;
      if (calls === 1) {
        return fakeResponse({}, 429, { headers: { 'Retry-After': 'soon' } });
      }
      return fakeResponse({ archives: [] });
    });
    await expect(fetchArchives(USERNAME, { fetchImpl, retryDelayMs: 0 })).resolves.toEqual([]);
    expect(calls).toBe(2);
  });

  it('gives up after exhausting 429 retries', async () => {
    const fetchImpl = createFetchMock(() => fakeResponse({}, 429));
    await expect(fetchArchives(USERNAME, { fetchImpl, retryDelayMs: 0 })).rejects.toMatchObject({
      code: 'rate_limited',
      status: 429,
    });
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it('retries network failures then succeeds', async () => {
    let calls = 0;
    const fetchImpl = createFetchMock(() => {
      calls += 1;
      if (calls === 1) return Promise.reject(new Error('offline'));
      return fakeResponse({ archives: [] });
    });
    await expect(fetchArchives(USERNAME, { fetchImpl, retryDelayMs: 0 })).resolves.toEqual([]);
    expect(calls).toBe(2);
  });

  it('maps persistent network failures to network', async () => {
    const fetchImpl = createFetchMock(() => Promise.reject(new Error('offline')));
    await expect(fetchArchives(USERNAME, { fetchImpl, retryDelayMs: 0 })).rejects.toMatchObject({
      code: 'network',
    });
  });

  it('maps invalid JSON to invalid_response', async () => {
    const fetchImpl = createFetchMock(() => fakeResponse(null, 200, { jsonError: true }));
    await expect(fetchArchives(USERNAME, { fetchImpl })).rejects.toMatchObject({
      code: 'invalid_response',
    });
  });
});

describe('abort handling', () => {
  it('rejects before fetching when the signal is already aborted', async () => {
    const controller = new AbortController();
    controller.abort();
    const fetchImpl = createFetchMock(() => fakeResponse({ archives: [] }));
    await expect(
      fetchArchives(USERNAME, { fetchImpl, signal: controller.signal }),
    ).rejects.toMatchObject({ name: 'AbortError' });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('propagates an abort raised by fetch', async () => {
    const fetchImpl = createFetchMock(() => Promise.reject(abortError()));
    await expect(fetchArchives(USERNAME, { fetchImpl })).rejects.toMatchObject({
      name: 'AbortError',
    });
  });

  it('cancels a pending retry delay when aborted', async () => {
    const controller = new AbortController();
    const fetchImpl = createFetchMock(() => Promise.reject(new Error('offline')));
    const promise = fetchArchives(USERNAME, {
      fetchImpl,
      retryDelayMs: 50,
      signal: controller.signal,
    });
    setTimeout(() => controller.abort(), 5);
    await expect(promise).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('rejects immediately when waiting with an already-aborted signal', async () => {
    const controller = new AbortController();
    const fetchImpl = createFetchMock(() => {
      controller.abort();
      return Promise.reject(new Error('offline'));
    });
    await expect(
      fetchArchives(USERNAME, { fetchImpl, signal: controller.signal, retryDelayMs: 0 }),
    ).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('identifies abort errors and ignores other values', () => {
    expect(isAbortError(abortError())).toBe(true);
    expect(isAbortError(new Error('x'))).toBe(false);
    expect(isAbortError(null)).toBe(false);
    expect(isAbortError('AbortError')).toBe(false);
  });

  it('throwIfAborted throws only when aborted', () => {
    const controller = new AbortController();
    expect(() => throwIfAborted(controller.signal)).not.toThrow();
    controller.abort();
    expect(() => throwIfAborted(controller.signal)).toThrow();
    expect(() => throwIfAborted()).not.toThrow();
  });
});

describe('describeSyncError', () => {
  it('maps API errors to friendly messages', () => {
    expect(describeSyncError(new ChesscomApiError('not_found', 'x'))).toContain(
      "couldn't find that chess.com username",
    );
    expect(describeSyncError(new ChesscomApiError('rate_limited', 'x'))).toContain('rate limiting');
    expect(describeSyncError(new ChesscomApiError('network', 'x'))).toContain("Couldn't reach");
    expect(describeSyncError(new ChesscomApiError('http_error', 'x', 503))).toContain('HTTP 503');
    expect(describeSyncError(new ChesscomApiError('http_error', 'x'))).toContain(
      'returned an error.',
    );
    expect(describeSyncError(new ChesscomApiError('invalid_response', 'x'))).toContain(
      'unexpected response',
    );
    expect(describeSyncError(new ChesscomApiError('unsafe_url', 'x'))).toContain(
      'unexpected response',
    );
    expect(describeSyncError(new Error('boom'))).toBe('Sync failed. Please try again.');
  });
});

describe('vi wiring', () => {
  it('uses the mocked fetch helper', () => {
    expect(vi.isMockFunction(createFetchMock(() => fakeResponse({})))).toBe(true);
  });
});
