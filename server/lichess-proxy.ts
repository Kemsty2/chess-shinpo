/**
 * Minimal, allowlisted proxy for Lichess's public games API.
 *
 * Only `GET /api/lichess/games/user/{username}` is proxied, with an allowlist of
 * numeric range parameters. The response is NDJSON (one JSON game per line) and
 * is never cached. This is not an open proxy.
 */

export const LICHESS_PROXY_PREFIX = '/api/lichess';
export const LICHESS_UPSTREAM_BASE = 'https://lichess.org/api';
export const LICHESS_USER_AGENT = 'ChessShinpo/0.1.0';
export const LICHESS_PROXY_TIMEOUT_MS = 15_000;
export const LICHESS_MAX_GAMES = 1000;
export const LICHESS_MAX_RESPONSE_BYTES = 10 * 1024 * 1024;

const USERNAME_PATTERN = /^[A-Za-z0-9_-]{2,30}$/;
const USER_GAMES_PATH_PATTERN = /^\/games\/user\/([A-Za-z0-9_-]{2,30})$/;
const DIGITS_PATTERN = /^\d{1,16}$/;
const MAX_GAMES_PATTERN = /^[1-9]\d{0,3}$/;
const MAX_GAMES_LIMIT = 1000;
const ALLOWED_QUERY_KEYS = new Set(['since', 'until', 'max']);

function parseTimestamp(value: string): number | null {
  if (!DIGITS_PATTERN.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

/**
 * Maps an allowlisted proxy path (with optional query string) to the Lichess
 * upstream URL, or returns null when the path or any query parameter is not allowed.
 */
export function resolveLichessUpstreamUrl(pathAndQuery: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(pathAndQuery, 'https://local.invalid');
  } catch {
    return null;
  }

  if (!parsed.pathname.startsWith(`${LICHESS_PROXY_PREFIX}/`)) return null;
  const rest = parsed.pathname.slice(LICHESS_PROXY_PREFIX.length);
  const match = USER_GAMES_PATH_PATTERN.exec(rest);
  const username = match?.[1];
  if (!username || !USERNAME_PATTERN.test(username)) return null;

  const sinceRaw = parsed.searchParams.get('since');
  const untilRaw = parsed.searchParams.get('until');
  const maxRaw = parsed.searchParams.get('max');

  for (const key of parsed.searchParams.keys()) {
    if (!ALLOWED_QUERY_KEYS.has(key)) return null;
    if (parsed.searchParams.getAll(key).length > 1) return null;
  }

  let since: number | null = null;
  let until: number | null = null;
  let max = LICHESS_MAX_GAMES;

  if (sinceRaw !== null) {
    since = parseTimestamp(sinceRaw);
    if (since === null) return null;
  }
  if (untilRaw !== null) {
    if (since === null) return null;
    until = parseTimestamp(untilRaw);
    if (until === null || until < since) return null;
  }
  if (maxRaw !== null) {
    if (!MAX_GAMES_PATTERN.test(maxRaw)) return null;
    const parsedMax = Number(maxRaw);
    if (parsedMax < 1 || parsedMax > MAX_GAMES_LIMIT) return null;
    max = parsedMax;
  }

  const upstream = new URL(`${LICHESS_UPSTREAM_BASE}/games/user/${username}`);
  upstream.searchParams.set('pgnInJson', 'true');
  upstream.searchParams.set('opening', 'true');
  upstream.searchParams.set('clocks', 'false');
  upstream.searchParams.set('evals', 'false');
  upstream.searchParams.set('finished', 'true');
  upstream.searchParams.set('ongoing', 'false');
  if (since !== null) upstream.searchParams.set('since', String(since));
  if (until !== null) upstream.searchParams.set('until', String(until));
  upstream.searchParams.set('max', String(max));
  return upstream.toString();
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

async function readLimitedBody(response: Response, maxBytes: number): Promise<string | null> {
  const contentLength = response.headers.get('content-length');
  if (contentLength !== null) {
    const length = Number(contentLength);
    if (Number.isFinite(length) && length > maxBytes) return null;
  }

  const body = response.body;
  if (body && typeof body.getReader === 'function') {
    const reader = body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
    const combined = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      combined.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return new TextDecoder().decode(combined);
  }

  const text = await response.text();
  if (new TextEncoder().encode(text).byteLength > maxBytes) return null;
  return text;
}

export async function handleLichessProxyRequest(
  request: Request,
  fetchImpl: typeof fetch = fetch,
  timeoutMs: number = LICHESS_PROXY_TIMEOUT_MS,
  maxResponseBytes: number = LICHESS_MAX_RESPONSE_BYTES,
): Promise<Response> {
  if (request.method !== 'GET') {
    return jsonResponse({ error: 'method_not_allowed' }, 405, { Allow: 'GET' });
  }

  let pathAndQuery: string;
  try {
    const url = new URL(request.url);
    pathAndQuery = `${url.pathname}${url.search}`;
  } catch {
    return jsonResponse({ error: 'bad_request' }, 400);
  }

  const upstreamUrl = resolveLichessUpstreamUrl(pathAndQuery);
  if (!upstreamUrl) {
    return jsonResponse({ error: 'not_found' }, 404);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const upstream = await fetchImpl(upstreamUrl, {
      method: 'GET',
      headers: {
        Accept: 'application/x-ndjson',
        'User-Agent': LICHESS_USER_AGENT,
      },
      redirect: 'error',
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

    const body = await readLimitedBody(upstream, maxResponseBytes);
    if (body === null) {
      return jsonResponse({ error: 'upstream_too_large' }, 502);
    }
    return new Response(body, {
      status: 200,
      headers: {
        'Content-Type': 'application/x-ndjson; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    });
  } catch {
    return jsonResponse({ error: 'upstream_unreachable' }, 502);
  } finally {
    clearTimeout(timer);
  }
}
