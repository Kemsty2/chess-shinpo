import { handleLichessProxyRequest } from '../../../server/lichess-proxy';

/**
 * Cloudflare Pages Function adapter: /api/lichess/* -> shared allowlisted Lichess proxy.
 * Any host with a fetch-style function runtime can wrap handleLichessProxyRequest the same way.
 */
export async function onRequest(context: { request: Request }): Promise<Response> {
  return handleLichessProxyRequest(context.request);
}
