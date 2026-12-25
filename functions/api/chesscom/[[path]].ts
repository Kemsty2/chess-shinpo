import { handleChesscomProxyRequest } from '../../../server/chesscom-proxy';

/**
 * Cloudflare Pages Function adapter: /api/chesscom/* -> shared allowlisted proxy.
 * Any host with a fetch-style function runtime can wrap handleChesscomProxyRequest the same way.
 */
export async function onRequest(context: { request: Request }): Promise<Response> {
  return handleChesscomProxyRequest(context.request);
}
