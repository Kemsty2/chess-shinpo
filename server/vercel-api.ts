/**
 * Vercel Function dispatcher for the same-origin API proxies.
 *
 * `api/[...path].ts` is served for every `/api/*` request on Vercel. It routes
 * chess.com and Lichess calls to the shared allowlisted handlers, so production
 * behaves like the Vite dev/preview middleware and the Cloudflare adapters.
 */

import { CHESSCOM_PROXY_PREFIX, handleChesscomProxyRequest } from './chesscom-proxy';
import { LICHESS_PROXY_PREFIX, handleLichessProxyRequest } from './lichess-proxy';

function jsonResponse(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}

export async function handleVercelApiRequest(request: Request): Promise<Response> {
  let pathname: string;
  try {
    pathname = new URL(request.url).pathname;
  } catch {
    return jsonResponse({ error: 'bad_request' }, 400);
  }

  if (pathname === CHESSCOM_PROXY_PREFIX || pathname.startsWith(`${CHESSCOM_PROXY_PREFIX}/`)) {
    return handleChesscomProxyRequest(request);
  }

  if (pathname === LICHESS_PROXY_PREFIX || pathname.startsWith(`${LICHESS_PROXY_PREFIX}/`)) {
    return handleLichessProxyRequest(request);
  }

  return jsonResponse({ error: 'not_found' }, 404);
}
