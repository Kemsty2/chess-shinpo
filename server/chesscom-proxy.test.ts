import { describe, expect, it } from 'vitest';
import {
  CHESSCOM_USER_AGENT,
  handleChesscomProxyRequest,
  resolveChesscomUpstreamUrl,
} from './chesscom-proxy';

function fakeUpstream(body: string, status = 200, headers: Record<string, string> = {}): Response {
  const lower = Object.fromEntries(
    Object.entries(headers).map(([key, value]) => [key.toLowerCase(), value]),
  );
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (name: string) => lower[name.toLowerCase()] ?? null },
    text: async () => body,
  } as unknown as Response;
}

describe('resolveChesscomUpstreamUrl', () => {
  it('maps allowlisted archives and monthly paths', () => {
    expect(resolveChesscomUpstreamUrl('/api/chesscom/player/alexmorgan/games/archives')).toBe(
      'https://api.chess.com/pub/player/alexmorgan/games/archives',
    );
    expect(resolveChesscomUpstreamUrl('/api/chesscom/player/Alex_1/games/2026/12')).toBe(
      'https://api.chess.com/pub/player/Alex_1/games/2026/12',
    );
  });

  it.each([
    '/api/chesscom',
    '/api/chesscom/',
    '/api/chesscom/player/alexmorgan',
    '/api/chesscom/player/alexmorgan/games',
    '/api/chesscom/player/alexmorgan/games/2026',
    '/api/chesscom/player/alexmorgan/games/2026/13',
    '/api/chesscom/player/alexmorgan/games/2026/00',
    '/api/chesscom/player/alexmorgan/games/2026/12/extra',
    '/api/chesscom/player/a/games/archives',
    '/api/chesscom/player/bad%2Fname/games/archives',
    '/api/chesscom/player/alexmorgan/clubs/1',
    '/api/other/player/alexmorgan/games/archives',
    '/api/chesscom/../chess.com/player/alexmorgan/games/archives',
  ])('rejects %s', (path) => {
    expect(resolveChesscomUpstreamUrl(path)).toBeNull();
  });
});

describe('handleChesscomProxyRequest', () => {
  it('fetches upstream with a server User-Agent and passes JSON through', async () => {
    let capturedUrl = '';
    let capturedHeaders: Record<string, string> | undefined;
    const fetchImpl = (async (url: RequestInfo | URL, init?: RequestInit) => {
      capturedUrl = String(url);
      capturedHeaders = init?.headers as Record<string, string>;
      return fakeUpstream('{"archives":[]}', 200);
    }) as unknown as typeof fetch;

    const response = await handleChesscomProxyRequest(
      new Request('http://localhost/api/chesscom/player/alexmorgan/games/archives'),
      fetchImpl,
    );

    expect(capturedUrl).toBe('https://api.chess.com/pub/player/alexmorgan/games/archives');
    expect(capturedHeaders).toMatchObject({
      Accept: 'application/json',
      'User-Agent': CHESSCOM_USER_AGENT,
    });
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('application/json');
    expect(response.headers.get('cache-control')).toBe('public, max-age=60');
    expect(await response.text()).toBe('{"archives":[]}');
  });

  it('rejects non-GET methods and unknown paths', async () => {
    const fetchImpl = (async () => fakeUpstream('{}')) as unknown as typeof fetch;
    const post = await handleChesscomProxyRequest(
      new Request('http://localhost/api/chesscom/player/alexmorgan/games/archives', {
        method: 'POST',
      }),
      fetchImpl,
    );
    expect(post.status).toBe(405);
    expect(post.headers.get('allow')).toBe('GET');

    const unknown = await handleChesscomProxyRequest(
      new Request('http://localhost/api/chesscom/player/alexmorgan/clubs/1'),
      fetchImpl,
    );
    expect(unknown.status).toBe(404);
  });

  it('handles an unparseable request URL', async () => {
    const fetchImpl = (async () => fakeUpstream('{}')) as unknown as typeof fetch;
    const response = await handleChesscomProxyRequest(
      { method: 'GET', url: 'not a url' } as Request,
      fetchImpl,
    );
    expect(response.status).toBe(400);
  });

  it('maps upstream 404, 429 (with Retry-After), and other failures', async () => {
    const notFound = await handleChesscomProxyRequest(
      new Request('http://localhost/api/chesscom/player/alexmorgan/games/archives'),
      (async () => fakeUpstream('{}', 404)) as unknown as typeof fetch,
    );
    expect(notFound.status).toBe(404);

    const rateLimited = await handleChesscomProxyRequest(
      new Request('http://localhost/api/chesscom/player/alexmorgan/games/archives'),
      (async () => fakeUpstream('{}', 429, { 'Retry-After': '30' })) as unknown as typeof fetch,
    );
    expect(rateLimited.status).toBe(429);
    expect(rateLimited.headers.get('retry-after')).toBe('30');

    const rateLimitedNoHeader = await handleChesscomProxyRequest(
      new Request('http://localhost/api/chesscom/player/alexmorgan/games/archives'),
      (async () => fakeUpstream('{}', 429)) as unknown as typeof fetch,
    );
    expect(rateLimitedNoHeader.status).toBe(429);

    const upstreamError = await handleChesscomProxyRequest(
      new Request('http://localhost/api/chesscom/player/alexmorgan/games/archives'),
      (async () => fakeUpstream('{}', 500)) as unknown as typeof fetch,
    );
    expect(upstreamError.status).toBe(502);
  });

  it('returns 502 when upstream fails or times out', async () => {
    const failing = await handleChesscomProxyRequest(
      new Request('http://localhost/api/chesscom/player/alexmorgan/games/archives'),
      (async () => Promise.reject(new Error('network down'))) as unknown as typeof fetch,
    );
    expect(failing.status).toBe(502);

    const hanging = (async (_url: RequestInfo | URL, init?: RequestInit) => {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
      });
    }) as unknown as typeof fetch;

    const timedOut = await handleChesscomProxyRequest(
      new Request('http://localhost/api/chesscom/player/alexmorgan/games/archives'),
      hanging,
      5,
    );
    expect(timedOut.status).toBe(502);
  });
});
