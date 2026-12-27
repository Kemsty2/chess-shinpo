/**
 * Minimal, allowlisted proxy for chess.com's public API.
 *
 * chess.com returns 403 to browser User-Agents on its public API, so the PWA calls
 * this same-origin endpoint and the server (Vite dev/preview middleware, the
 * Vercel Function adapter, or the Cloudflare Pages Function adapter) fetches
 * chess.com with a proper User-Agent.
 *
 * Only archives and monthly game archive URLs are proxied; this is not an open proxy.
 */

export const CHESSCOM_PROXY_PREFIX = '/api/chesscom';
export const CHESSCOM_UPSTREAM_BASE = 'https://api.chess.com/pub';
export const CHESSCOM_USER_AGENT = 'ChessShinpo/0.1.0';
export const CHESSCOM_PROXY_TIMEOUT_MS = 10_000;

const USERNAME_PATTERN = /^[A-Za-z0-9_-]{2,30}$/;
const ARCHIVE_PATH_PATTERN = /^\/player\/([A-Za-z0-9_-]{2,30})\/games\/(archives|\d{4}\/\d{2})$/;

/**
 * Maps an allowlisted proxy path to the chess.com upstream URL, or returns null.
 */
export function resolveChesscomUpstreamUrl(pathname: string): string | null {
  if (!pathname.startsWith(`${CHESSCOM_PROXY_PREFIX}/`)) return null;

  const rest = pathname.slice(CHESSCOM_PROXY_PREFIX.length);
  const match = ARCHIVE_PATH_PATTERN.exec(rest);
  if (!match) return null;

  const username = match[1];
  const resource = match[2];
  if (!username || !resource || !USERNAME_PATTERN.test(username)) return null;

  if (resource !== 'archives') {
    const [year, month] = resource.split('/');
    const monthNumber = Number(month);
    if (!year || !month || monthNumber < 1 || monthNumber > 12) return null;
  }

  return `${CHESSCOM_UPSTREAM_BASE}/player/${username}/games/${resource}`;
}

function jsonResponse(
  body: unknown,
  status: number,
  headers: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...headers,
    },
  });
}

export async function handleChesscomProxyRequest(
  request: Request,
  fetchImpl: typeof fetch = fetch,
  timeoutMs: number = CHESSCOM_PROXY_TIMEOUT_MS,
): Promise<Response> {
  if (request.method !== 'GET') {
    return jsonResponse({ error: 'method_not_allowed' }, 405, { Allow: 'GET' });
  }

  let pathname: string;
  try {
    pathname = new URL(request.url).pathname;
  } catch {
    return jsonResponse({ error: 'bad_request' }, 400);
  }

  const upstreamUrl = resolveChesscomUpstreamUrl(pathname);
  if (!upstreamUrl) {
    return jsonResponse({ error: 'not_found' }, 404);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const upstream = await fetchImpl(upstreamUrl, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'User-Agent': CHESSCOM_USER_AGENT,
      },
      signal: controller.signal,
    });

    if (upstream.status === 404) {
      return jsonResponse({ error: 'not_found' }, 404);
    }
    if (upstream.status === 429) {
      const retryAfter = upstream.headers.get('retry-after');
      return jsonResponse(
        { error: 'rate_limited' },
        429,
        retryAfter ? { 'Retry-After': retryAfter } : {},
      );
    }
    if (!upstream.ok) {
      return jsonResponse({ error: 'upstream_error', status: upstream.status }, 502);
    }

    const body = await upstream.text();
    return new Response(body, {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'public, max-age=60',
      },
    });
  } catch {
    return jsonResponse({ error: 'upstream_unreachable' }, 502);
  } finally {
    clearTimeout(timer);
  }
}
