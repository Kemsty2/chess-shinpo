import { handleVercelApiRequest } from '../server/vercel-api';

/**
 * Vercel Function (Web fetch handler): serves /api/chesscom/* and /api/lichess/*
 * through the shared allowlisted proxies. Never widen this into an open proxy.
 */
export default {
  fetch(request: Request): Promise<Response> {
    return handleVercelApiRequest(request);
  },
};
