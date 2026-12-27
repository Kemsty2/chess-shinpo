import { handleLlmProxyRequest } from '../../server/llm-proxy.js';

/**
 * Vercel Function: POST /api/llm/generate-puzzles
 * Delegates to the shared server-side LLM proxy so API keys stay off the client.
 */
export default {
  fetch(request: Request): Promise<Response> {
    return handleLlmProxyRequest(request);
  },
};
