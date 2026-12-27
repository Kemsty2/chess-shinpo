import { handleLichessProxyRequest } from '../../../server/lichess-proxy';

/**
 * Cloudflare Pages Function adapter: /api/lichess/* -> shared allowlisted Lichess proxy.
 * Vercel uses the api/lichess/games/user/[username].ts route file for the same delegation.
 */
export async function onRequest(context: { request: Request }): Promise<Response> {
  return handleLichessProxyRequest(context.request);
}
