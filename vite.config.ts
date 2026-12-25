/// <reference types="vitest/config" />
import type { IncomingMessage, ServerResponse } from 'node:http';
import { Buffer } from 'node:buffer';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { CHESSCOM_PROXY_PREFIX, handleChesscomProxyRequest } from './server/chesscom-proxy.ts';

type ProxyMiddleware = (
  req: IncomingMessage,
  res: ServerResponse,
  next: (err?: unknown) => void,
) => void;

function chesscomProxyMiddleware(): ProxyMiddleware {
  return (req, res, next) => {
    const rawUrl = req.url ?? '/';
    if (!rawUrl.startsWith(`${CHESSCOM_PROXY_PREFIX}/`)) {
      next();
      return;
    }

    void (async () => {
      try {
        const host = req.headers.host ?? 'localhost';
        const request = new Request(`http://${host}${rawUrl}`, {
          method: req.method ?? 'GET',
          headers: { accept: req.headers.accept ?? '' },
        });
        const response = await handleChesscomProxyRequest(request);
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

function chesscomProxyPlugin(): Plugin {
  return {
    name: 'chess-shinpo:chesscom-proxy',
    configureServer(server) {
      server.middlewares.use(chesscomProxyMiddleware());
    },
    configurePreviewServer(server) {
      server.middlewares.use(chesscomProxyMiddleware());
    },
  };
}

export default defineConfig({
  plugins: [
    react(),
    chesscomProxyPlugin(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        id: '/',
        name: 'Chess Shinpo',
        short_name: 'Shinpo',
        description:
          'Review your chess.com games, turn your mistakes into lessons and puzzles, and practice the positions you got wrong.',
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
