import { describe, expect, it } from 'vitest';
import {
  LICHESS_USER_AGENT,
  handleLichessProxyRequest,
  resolveLichessUpstreamUrl,
} from './lichess-proxy';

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

describe('resolveLichessUpstreamUrl', () => {
  it('maps the allowlisted user games endpoint with fixed upstream options', () => {
    const url = resolveLichessUpstreamUrl('/api/lichess/games/user/Thibault?since=1000&until=2000');
    expect(url).toContain('https://lichess.org/api/games/user/Thibault?');
    const parsed = new URL(url!);
    expect(parsed.pathname).toBe('/api/games/user/Thibault');
    expect(parsed.searchParams.get('since')).toBe('1000');
    expect(parsed.searchParams.get('until')).toBe('2000');
    expect(parsed.searchParams.get('pgnInJson')).toBe('true');
    expect(parsed.searchParams.get('opening')).toBe('true');
    expect(parsed.searchParams.get('finished')).toBe('true');
    expect(parsed.searchParams.get('clocks')).toBe('false');
    expect(parsed.searchParams.get('evals')).toBe('false');
    // An omitted max is capped server-side instead of fetching a full history.
    expect(parsed.searchParams.get('max')).toBe('1000');
  });

  it('accepts max without since/until', () => {
    const url = resolveLichessUpstreamUrl('/api/lichess/games/user/alex_1-2?max=50');
    expect(new URL(url!).searchParams.get('max')).toBe('50');
  });

  it.each([
    '/api/lichess',
    '/api/lichess/',
    '/api/lichess/games/user',
    '/api/lichess/games/user/a',
    '/api/lichess/games/user/bad%2Fname',
    '/api/lichess/games/user/alexmorgan/extra',
    '/api/lichess/games/user/alexmorgan?token=secret',
    '/api/lichess/games/user/alexmorgan?since=-1',
    '/api/lichess/games/user/alexmorgan?since=abc',
    '/api/lichess/games/user/alexmorgan?until=10',
    '/api/lichess/games/user/alexmorgan?since=2000&until=1000',
    '/api/lichess/games/user/alexmorgan?max=0',
    '/api/lichess/games/user/alexmorgan?max=100000',
    '/api/lichess/games/user/alexmorgan?max=1.5',
    '/api/lichess/games/user/alexmorgan?since=1&since=2',
    '/api/lichess/games/user/alexmorgan?=1',
    '/api/lichess/games/user/alexmorgan?since=1&unknown=2',
    '/api/lichess/games/user/%2e%2e',
    '/api/lichess/games/user/alexmorgan/%2e%2e',
    '/api/lichess/../chess.com/games/user/alexmorgan',
    '/api/lichess/user/alexmorgan',
    '/api/other/games/user/alexmorgan',
  ])('rejects %s', (path) => {
    expect(resolveLichessUpstreamUrl(path)).toBeNull();
  });
});

describe('handleLichessProxyRequest', () => {
  it('fetches upstream as NDJSON with a server User-Agent and no caching', async () => {
    let capturedUrl = '';
    let capturedHeaders: Record<string, string> | undefined;
    let capturedRedirect: RequestRedirect | undefined;
    const fetchImpl = (async (url: RequestInfo | URL, init?: RequestInit) => {
      capturedUrl = String(url);
      capturedHeaders = init?.headers as Record<string, string>;
      capturedRedirect = init?.redirect;
      return fakeUpstream('{"id":"abc"}\n', 200);
    }) as unknown as typeof fetch;

    const request = new Request(
      'http://localhost/api/lichess/games/user/Thibault?since=1000&max=10',
    );
    const response = await handleLichessProxyRequest(request, fetchImpl);

    const parsed = new URL(capturedUrl);
    expect(parsed.origin).toBe('https://lichess.org');
    expect(parsed.pathname).toBe('/api/games/user/Thibault');
    expect(parsed.searchParams.get('since')).toBe('1000');
    expect(parsed.searchParams.get('max')).toBe('10');
    expect(capturedHeaders).toMatchObject({
      Accept: 'application/x-ndjson',
      'User-Agent': LICHESS_USER_AGENT,
    });
    expect(capturedRedirect).toBe('error');
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('application/x-ndjson');
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.text()).toBe('{"id":"abc"}\n');
  });

  it('rejects non-GET methods and unallowlisted paths or params', async () => {
    let called = false;
    const fetchImpl = (async () => {
      called = true;
      return fakeUpstream('{}');
    }) as unknown as typeof fetch;

    const post = await handleLichessProxyRequest(
      new Request('http://localhost/api/lichess/games/user/Thibault', { method: 'POST' }),
      fetchImpl,
    );
    expect(post.status).toBe(405);
    expect(post.headers.get('allow')).toBe('GET');

    const unknown = await handleLichessProxyRequest(
      new Request('http://localhost/api/lichess/games/user/Thibault?token=secret'),
      fetchImpl,
    );
    expect(unknown.status).toBe(404);
    expect(called).toBe(false);
  });

  it('handles an unparseable request URL', async () => {
    const fetchImpl = (async () => fakeUpstream('{}')) as unknown as typeof fetch;
    const response = await handleLichessProxyRequest(
      { method: 'GET', url: 'not a url' } as Request,
      fetchImpl,
    );
    expect(response.status).toBe(400);
  });

  it('maps upstream 404, 429 (with Retry-After), and other failures', async () => {
    const request = () => new Request('http://localhost/api/lichess/games/user/Thibault');

    const notFound = await handleLichessProxyRequest(request(), (async () =>
      fakeUpstream('{}', 404)) as unknown as typeof fetch);
    expect(notFound.status).toBe(404);

    const rateLimited = await handleLichessProxyRequest(request(), (async () =>
      fakeUpstream('{}', 429, { 'Retry-After': '30' })) as unknown as typeof fetch);
    expect(rateLimited.status).toBe(429);
    expect(rateLimited.headers.get('retry-after')).toBe('30');

    const rateLimitedNoHeader = await handleLichessProxyRequest(request(), (async () =>
      fakeUpstream('{}', 429)) as unknown as typeof fetch);
    expect(rateLimitedNoHeader.status).toBe(429);

    const upstreamError = await handleLichessProxyRequest(request(), (async () =>
      fakeUpstream('{}', 500)) as unknown as typeof fetch);
    expect(upstreamError.status).toBe(502);
  });

  it('returns 502 when upstream fails or times out', async () => {
    const request = () => new Request('http://localhost/api/lichess/games/user/Thibault');

    const failing = await handleLichessProxyRequest(request(), (async () =>
      Promise.reject(new Error('network down'))) as unknown as typeof fetch);
    expect(failing.status).toBe(502);

    const hanging = (async (_url: RequestInfo | URL, init?: RequestInit) => {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
      });
    }) as unknown as typeof fetch;

    const timedOut = await handleLichessProxyRequest(request(), hanging, 5);
    expect(timedOut.status).toBe(502);
  });

  it('rejects responses whose Content-Length or byte size exceeds the cap', async () => {
    const request = () => new Request('http://localhost/api/lichess/games/user/Thibault');

    const declaredBig = fakeUpstream('small', 200, { 'Content-Length': '100' });
    const byHeader = await handleLichessProxyRequest(
      request(),
      (async () => declaredBig) as unknown as typeof fetch,
      1000,
      10,
    );
    expect(byHeader.status).toBe(502);
    expect(await byHeader.json()).toEqual({ error: 'upstream_too_large' });

    const streamedBig = new Response('0123456789abcdef', { status: 200 });
    const byStream = await handleLichessProxyRequest(
      request(),
      (async () => streamedBig) as unknown as typeof fetch,
      1000,
      10,
    );
    expect(byStream.status).toBe(502);
    expect(await byStream.json()).toEqual({ error: 'upstream_too_large' });

    const streamedSmall = new Response('{"id":"abc"}\n', { status: 200 });
    const ok = await handleLichessProxyRequest(
      request(),
      (async () => streamedSmall) as unknown as typeof fetch,
      1000,
      100,
    );
    expect(ok.status).toBe(200);
    expect(await ok.text()).toBe('{"id":"abc"}\n');

    const fallbackBig = fakeUpstream('x'.repeat(20), 200);
    const byText = await handleLichessProxyRequest(
      request(),
      (async () => fallbackBig) as unknown as typeof fetch,
      1000,
      10,
    );
    expect(byText.status).toBe(502);
  });
});
