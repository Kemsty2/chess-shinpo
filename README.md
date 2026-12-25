# Chess Shinpo

Turn your chess.com mistakes into lessons and puzzles.

A responsive, offline-capable PWA that imports your public chess.com games, analyzes your
mistakes locally with Stockfish, and builds a personal puzzle bank from the positions you got
wrong.

**Status:** Phase 0 — app shell, design system and core primitives are in place. Game import and
analysis arrive in the next phases.

## Quick start

```bash
npm install
npm run dev
```

```bash
npm run build      # production build + PWA service worker in dist/
npm run preview    # serve the production build
npm run verify     # typecheck + lint + tests with coverage
npm run e2e        # Playwright smoke tests (uses installed Chrome)
```

## Design

The visual language — **Clubhouse Editorial** — lives in `docs/design/`:

- `DESIGN.md` — direction, tokens, components, screen specs, accessibility rules
- `design-tokens.json` — canonical token values
- `tokens.css` — CSS custom properties (also copied to `src/styles/tokens.css`)
- `design-preview.html` — self-contained interactive style preview (light, dark, screens)

Preview: open `docs/design/design-preview.html` in a browser (`?theme=dark` for Night Club).

## Privacy

v1 runs entirely in the browser: chess.com public data is fetched directly (no login), analysis
runs locally in a Web Worker, and games/puzzles are stored in IndexedDB on your device. No
backend or accounts are required.
