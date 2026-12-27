import { stripVercelRouteUsername } from '../../../../server/vercel-request.js';
import { handleLichessProxyRequest } from '../../../../server/lichess-proxy.js';

/**
 * Vercel Function: GET /api/lichess/games/user/{username}
 * Delegates to the shared allowlisted Lichess proxy.
 */
export default {
  fetch(request: Request): Promise<Response> {
    return handleLichessProxyRequest(stripVercelRouteUsername(request));
  },
};
