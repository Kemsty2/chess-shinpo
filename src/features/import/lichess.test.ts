import { describe, expect, it, vi } from 'vitest';
import {
  describeLichessError,
  fetchLichessGames,
  LichessApiError,
  LICHESS_PROXY_BASE,
} from './lichess';
import {
  LICHESS_RECORDS,
  LICHESS_WIN,
  lichessNdjson,
  lichessResponse,
} from '../../test/fixtures/lichess';

function fetchReturning(body: string, status = 200, headers: Record<string, string> = {}) {
  return vi.fn(async () => lichessResponse(body, status, headers)) as unknown as typeof fetch;
}

describe('fetchLichessGames', () => {
  it('requests the proxy as NDJSON and parses one game per line', async () => {
    const fetchImpl = vi.fn(async () =>
      lichessResponse(`\n${lichessNdjson(LICHESS_RECORDS)}\n\n`),
    ) as unknown as typeof fetch;

    const records = await fetchLichessGames(' Thibault ', {
      fetchImpl,
      since: 1000,
      until: 2000,
      max: 50,
    });

    expect(records).toHaveLength(4);
    expect(records[0]?.id).toBe(LICHESS_WIN.id);
    const [url, init] = vi.mocked(fetchImpl).mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`${LICHESS_PROXY_BASE}/games/user/thibault?since=1000&until=2000&max=50`);
    expect(init.method).toBe('GET');
    expect(init.headers).toMatchObject({ Accept: 'application/x-ndjson' });
  });

  it('returns an empty list for an empty NDJSON body', async () => {
    const records = await fetchLichessGames('thibault', {
      fetchImpl: fetchReturning('\n  \n'),
    });
    expect(records).toEqual([]);
  });

  it('retries network errors and 429 responses before succeeding', async () => {
    vi.useFakeTimers();
    try {
      let calls = 0;
      const fetchImpl = vi.fn(async () => {
        calls += 1;
        if (calls === 1) throw new Error('offline');
        if (calls === 2) return lichessResponse('{}', 429, { 'Retry-After': '0' });
        return lichessResponse(lichessNdjson([LICHESS_WIN]));
      }) as unknown as typeof fetch;

      const promise = fetchLichessGames('thibault', {
        fetchImpl,
        retryDelayMs: 5,
      });
      await vi.runAllTimersAsync();
      const records = await promise;
      expect(calls).toBe(3);
      expect(records).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('maps HTTP failures to typed errors', async () => {
    await expect(
      fetchLichessGames('missing', {
        fetchImpl: fetchReturning('{"error":"not_found"}', 404),
        maxRetries: 0,
      }),
    ).rejects.toMatchObject({ code: 'not_found', status: 404 });

    await expect(
      fetchLichessGames('thibault', {
        fetchImpl: fetchReturning('{}', 429),
        maxRetries: 0,
      }),
    ).rejects.toMatchObject({ code: 'rate_limited', status: 429 });

    await expect(
      fetchLichessGames('thibault', {
        fetchImpl: fetchReturning('{}', 500),
        maxRetries: 0,
      }),
    ).rejects.toMatchObject({ code: 'http_error', status: 500 });
  });

  it('reports network failures after retries and invalid NDJSON lines', async () => {
    const offline = vi.fn(async () => {
      throw new Error('down');
    }) as unknown as typeof fetch;
    await expect(
      fetchLichessGames('thibault', { fetchImpl: offline, maxRetries: 0 }),
    ).rejects.toMatchObject({ code: 'network' });

    await expect(
      fetchLichessGames('thibault', { fetchImpl: fetchReturning('not json') }),
    ).rejects.toMatchObject({ code: 'invalid_response' });
    await expect(
      fetchLichessGames('thibault', { fetchImpl: fetchReturning('[1,2]') }),
    ).rejects.toMatchObject({ code: 'invalid_response' });
  });

  it('aborts in-flight requests and rejects aborted waits', async () => {
    const controller = new AbortController();
    const abortError = () => {
      const error = new Error('aborted');
      error.name = 'AbortError';
      return error;
    };
    const hanging = vi.fn(
      (_url: RequestInfo | URL, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(abortError()));
        }),
    ) as unknown as typeof fetch;

    const promise = fetchLichessGames('thibault', {
      fetchImpl: hanging,
      signal: controller.signal,
    });
    controller.abort();
    await expect(promise).rejects.toMatchObject({ name: 'AbortError' });

    const alreadyAborted = new AbortController();
    alreadyAborted.abort();
    await expect(
      fetchLichessGames('thibault', {
        fetchImpl: hanging,
        signal: alreadyAborted.signal,
      }),
    ).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('rethrows an abort raised while reading the response body', async () => {
    const bodyAbort = {
      ok: true,
      status: 200,
      headers: { get: () => null },
      text: async () => {
        const error = new Error('aborted');
        error.name = 'AbortError';
        throw error;
      },
    } as unknown as Response;
    await expect(
      fetchLichessGames('thibault', {
        fetchImpl: vi.fn(async () => bodyAbort) as unknown as typeof fetch,
      }),
    ).rejects.toMatchObject({ name: 'AbortError' });
  });
});

describe('describeLichessError', () => {
  it('turns typed errors and unknown failures into friendly copy', () => {
    expect(describeLichessError(new LichessApiError('not_found', 'x'))).toContain(
      "couldn't find that Lichess username",
    );
    expect(describeLichessError(new LichessApiError('rate_limited', 'x'))).toContain(
      'rate limiting',
    );
    expect(describeLichessError(new LichessApiError('network', 'x'))).toContain(
      "Couldn't reach Lichess",
    );
    expect(describeLichessError(new LichessApiError('http_error', 'x', 502))).toContain('HTTP 502');
    expect(describeLichessError(new LichessApiError('invalid_response', 'x'))).toContain(
      'unexpected response',
    );
    expect(describeLichessError(new Error('boom'))).toBe('Sync failed. Please try again.');
  });
});
