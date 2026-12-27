/// <reference types="vitest/config" />
import type { IncomingMessage, ServerResponse } from 'node:http';
import { Buffer } from 'node:buffer';
import { readFileSync } from 'node:fs';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { CHESSCOM_PROXY_PREFIX, handleChesscomProxyRequest } from './server/chesscom-proxy.ts';
import { LICHESS_PROXY_PREFIX, handleLichessProxyRequest } from './server/lichess-proxy.ts';
import { LLM_PROXY_PREFIX, handleLlmProxyRequest } from './server/llm-proxy.ts';

type ProxyMiddleware = (
  req: IncomingMessage,
  res: ServerResponse,
  next: (err?: unknown) => void,
) => void;

const MAX_MIDDLEWARE_BODY_BYTES = 1024 * 1024;

function readAppVersion(): string {
  try {
    const raw = readFileSync(new URL('./package.json', import.meta.url), 'utf8');
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      'version' in parsed &&
      typeof parsed.version === 'string' &&
      parsed.version.trim().length > 0
    ) {
      return parsed.version.trim();
    }
  } catch {
    // Fall back to a neutral version if package.json cannot be read.
  }
  return '0.0.0';
}

const APP_VERSION = readAppVersion();

function readRequestBody(req: IncomingMessage): Promise<Buffer | null> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    let tooLarge = false;
    req.on('data', (chunk: Buffer | string) => {
      if (tooLarge) return;
      const buffer = typeof chunk === 'string' ? Buffer.from(chunk) : chunk;
      total += buffer.byteLength;
      if (total > MAX_MIDDLEWARE_BODY_BYTES) {
        tooLarge = true;
        chunks.length = 0;
        return;
      }
      chunks.push(buffer);
    });
    req.on('end', () => resolve(tooLarge ? null : Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function proxyMiddleware(
  prefix: string,
  handler: (request: Request) => Promise<Response>,
): ProxyMiddleware {
  return (req, res, next) => {
    const rawUrl = req.url ?? '/';
    if (!rawUrl.startsWith(`${prefix}/`)) {
      next();
      return;
    }

    void (async () => {
      try {
        const method = req.method ?? 'GET';
        const hasBody = method !== 'GET' && method !== 'HEAD';
        const body = hasBody ? await readRequestBody(req) : null;
        if (hasBody && body === null) {
          res.statusCode = 413;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ error: 'payload_too_large' }));
          return;
        }
        const headers: Record<string, string> = {
          accept: req.headers.accept ?? '',
        };
        if (typeof req.headers['content-type'] === 'string') {
          headers['content-type'] = req.headers['content-type'];
        }
        if (typeof req.headers['sec-fetch-site'] === 'string') {
          headers['sec-fetch-site'] = req.headers['sec-fetch-site'];
        }
        const request = new Request(`http://localhost${rawUrl}`, {
          method,
          headers,
          ...(body && body.byteLength > 0 ? { body: new Uint8Array(body) } : {}),
        });
        const response = await handler(request);
        res.statusCode = response.status;
        response.headers.forEach((value, key) => {
          res.setHeader(key, value);
        });
        res.end(Buffer.from(await response.arrayBuffer()));
      } catch (error) {
        next(error);
      }
    })();
  };
}

function apiProxyPlugin(): Plugin {
  return {
    name: 'chess-shinpo:api-proxy',
    configureServer(server) {
      const env = { ...loadEnv(server.config.mode, server.config.envDir, ''), ...process.env };
      server.middlewares.use(proxyMiddleware(CHESSCOM_PROXY_PREFIX, handleChesscomProxyRequest));
      server.middlewares.use(proxyMiddleware(LICHESS_PROXY_PREFIX, handleLichessProxyRequest));
      server.middlewares.use(
        proxyMiddleware(LLM_PROXY_PREFIX, (request) => handleLlmProxyRequest(request, fetch, env)),
      );
    },
    configurePreviewServer(server) {
      const env = { ...loadEnv(server.config.mode, server.config.envDir, ''), ...process.env };
      server.middlewares.use(proxyMiddleware(CHESSCOM_PROXY_PREFIX, handleChesscomProxyRequest));
      server.middlewares.use(proxyMiddleware(LICHESS_PROXY_PREFIX, handleLichessProxyRequest));
      server.middlewares.use(
        proxyMiddleware(LLM_PROXY_PREFIX, (request) => handleLlmProxyRequest(request, fetch, env)),
      );
    },
  };
}

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(APP_VERSION),
  },
  plugins: [
    react(),
    apiProxyPlugin(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        id: '/',
        name: 'Chess Shinpo',
        short_name: 'Shinpo',
        description:
          'Review your chess.com, Lichess or PGN games, turn your mistakes into lessons and puzzles, and practice the positions you got wrong.',
        lang: 'en',
        dir: 'ltr',
        theme_color: '#F7F4EE',
        background_color: '#F7F4EE',
        display: 'standalone',
        display_override: ['standalone', 'minimal-ui'],
        orientation: 'any',
        start_url: '/',
        scope: '/',
        categories: ['education', 'games'],
        icons: [
          {
            src: '/icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/icons/icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
        shortcuts: [
          {
            name: 'Games',
            short_name: 'Games',
            url: '/games',
            icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
          },
          {
            name: 'Puzzles',
            short_name: 'Puzzles',
            url: '/puzzles',
            icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
          },
          {
            name: 'Lessons',
            short_name: 'Lessons',
            url: '/lessons',
            icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
          },
          {
            name: 'Progress',
            short_name: 'Progress',
            url: '/progress',
            icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2,wasm}'],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        // Never serve stale API responses or intercept chess.com proxy calls.
        navigateFallbackDenylist: [/^\/api\//],
      },
    }),
  ],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.{test,spec}.{ts,tsx}', 'server/**/*.{test,spec}.ts'],
    css: true,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/main.tsx', 'src/vite-env.d.ts', 'src/test/**', 'src/**/*.d.ts'],
      thresholds: {
        lines: 80,
        functions: 80,
        branches: 80,
        statements: 80,
      },
    },
  },
});
