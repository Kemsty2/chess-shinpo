import { handleLlmProxyRequest } from '../../../server/llm-proxy';

/**
 * Cloudflare Pages Function adapter: /api/llm/* -> shared server-side LLM proxy.
 * Vercel uses the api/llm/generate-puzzles.ts route file for the same delegation.
 */
export async function onRequest(context: {
  request: Request;
  env?: Record<string, unknown>;
}): Promise<Response> {
  const env: Record<string, string | undefined> = {};
  if (context.env) {
    for (const [key, value] of Object.entries(context.env)) {
      if (typeof value === 'string') env[key] = value;
    }
  }
  return handleLlmProxyRequest(context.request, fetch, env);
}
