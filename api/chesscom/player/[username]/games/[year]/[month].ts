import { handleChesscomProxyRequest } from '../../../../../../server/chesscom-proxy.js';

/**
 * Vercel Function: GET /api/chesscom/player/{username}/games/{year}/{month}
 * Delegates to the shared allowlisted chess.com proxy.
 */
export default {
  fetch(request: Request): Promise<Response> {
    return handleChesscomProxyRequest(request);
  },
};
