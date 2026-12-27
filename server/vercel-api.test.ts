import { afterEach, describe, expect, it, vi } from 'vitest';
import { handleVercelApiRequest } from './vercel-api';

function stubUpstream(body = '{}', contentType = 'application/json'): ReturnType<typeof vi.fn> {
  const fetchMock = vi.fn(
    async () => new Response(body, { status: 200, headers: { 'Content-Type': contentType } }),
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('handleVercelApiRequest', () => {
  it('routes chess.com API paths to the shared proxy', async () => {
    const fetchMock = stubUpstream();

    const response = await handleVercelApiRequest(
      new Request('https://chess.example/api/chesscom/player/alexmorgan/games/archives'),
    );

    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.chess.com/pub/player/alexmorgan/games/archives',
      expect.objectContaining({ method: 'GET' }),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('application/json');
  });

  it('routes Lichess API paths with their allowlisted query string', async () => {
    const fetchMock = stubUpstream('{"id":"abc"}\n', 'application/x-ndjson');

    const response = await handleVercelApiRequest(
      new Request('https://chess.example/api/lichess/games/user/alexmorgan?max=10'),
    );

    const upstreamUrl = String(fetchMock.mock.calls[0]?.[0]);
    expect(upstreamUrl).toContain('https://lichess.org/api/games/user/alexmorgan?');
    expect(new URL(upstreamUrl).searchParams.get('max')).toBe('10');
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('application/x-ndjson');
  });

  it('returns JSON 404 for unknown API paths without calling upstream', async () => {
    const fetchMock = stubUpstream();

    const response = await handleVercelApiRequest(
      new Request('https://chess.example/api/not-a-proxy'),
    );

    expect(response.status).toBe(404);
    expect(JSON.parse(await response.text())).toEqual({ error: 'not_found' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('keeps non-GET methods rejected by the shared proxy handlers', async () => {
    stubUpstream();

    const response = await handleVercelApiRequest(
      new Request('https://chess.example/api/chesscom/player/alexmorgan/games/archives', {
        method: 'POST',
      }),
    );

    expect(response.status).toBe(405);
    expect(response.headers.get('allow')).toBe('GET');
  });
});
