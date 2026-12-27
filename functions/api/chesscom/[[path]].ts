import { handleChesscomProxyRequest } from '../../../server/chesscom-proxy';

/**
 * Cloudflare Pages Function adapter: /api/chesscom/* -> shared allowlisted proxy.
 * Vercel uses api/[...path].ts + server/vercel-api.ts for the same delegation.
 */
export async function onRequest(context: { request: Request }): Promise<Response> {
  return handleChesscomProxyRequest(context.request);
}
