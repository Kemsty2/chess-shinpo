# Chess Shinpo — Agent Guide

Chess Shinpo is a phone-first PWA that imports your public chess.com games, analyzes your
mistakes locally with Stockfish, and turns them into lessons and puzzles.

**Current milestone: Phase 1 complete — chess.com sync, IndexedDB library, filters, PGN game
viewer. Next: Phase 2 — Stockfish WASM analysis pipeline.**

## Commands

Run from the project root:

| Command                                   | Purpose                                                                                               |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `npm run dev`                             | Vite dev server (includes the `/api/chesscom` proxy middleware)                                       |
| `npm run build`                           | Typecheck + production build (`dist/`) with PWA service worker                                        |
| `npm run preview`                         | Serve the production build locally (also includes the proxy middleware)                               |
| `npm run typecheck`                       | `tsc --noEmit`                                                                                        |
| `npm run lint`                            | ESLint (flat config)                                                                                  |
| `npm run format` / `npm run format:check` | Prettier                                                                                              |
| `npm test`                                | Vitest unit/integration tests                                                                         |
| `npm run test:coverage`                   | Vitest + V8 coverage (80% thresholds enforced)                                                        |
| `npm run e2e`                             | Playwright smoke tests against the production preview (uses installed Chrome via `channel: 'chrome'`) |
| `npm run verify`                          | typecheck + lint + test:coverage                                                                      |

Notes:

- `npm run e2e` starts its own `vite preview` on `127.0.0.1:4173`; tests cover shell navigation,
  theme toggle, mobile bottom nav, offline shell reload, and a mocked chess.com sync → filter →
  game viewer flow. Do not run two preview/e2e/dev servers for this project simultaneously —
  Vite's command lock rejects a second server unless you pass `--bypass-lock`.
- On this Windows machine, if the `npm` shim is unavailable in bash, run
  `node "C:/Program Files/nodejs/node_modules/npm/bin/npm-cli.js" run <script>`.

## Stack

- Vite 8, React 19, TypeScript 6 (strict, including `noUncheckedIndexedAccess`)
- React Router 7
- Dexie 4 + `dexie-react-hooks` (IndexedDB), `chess.js` 1.4 (PGN parsing, SAN, FEN, legal moves)
- CSS Modules + CSS custom properties (no UI kit, no Tailwind)
- Self-hosted fonts via `@fontsource` packages (latin woff2 only)
- `vite-plugin-pwa` (Workbox `generateSW`, `registerType: 'autoUpdate'`)
- Vitest + Testing Library + jsdom + `fake-indexeddb`; Playwright (`@playwright/test`)

## Structure

```
docs/design/           DESIGN.md, design-tokens.json, tokens.css, design-preview.html
public/                favicon.svg, icons/ (192, 512, maskable 512, apple-touch 180)
server/                chesscom-proxy.ts + tests (allowlisted chess.com fetch proxy)
functions/api/chesscom/[[path]].ts   Cloudflare Pages Function adapter for the proxy
src/
  app/                 AppShell, theme provider/toggle, routing shell styles
  components/
    brand/             Logo mark + wordmark
    chess/             Board + board-utils (FEN → squares, orientation)
    ui/                Button, IconButton, SeverityBadge, Card, Chip, Pill,
                       ProgressBar, Feedback (Skeleton/EmptyState/ErrorState), PageHeader, icons
  db/                  Dexie database schema + repositories (profile, games, syncMonths)
  features/
    import/            chess.com client, game mapper, sync service, SyncPanel
    games/             GamesPage (library + filters), GameDetailPage, GameViewer,
                       pgn parser, formatting helpers
  pages/               HomePage + placeholder Puzzles/Progress/404
  styles/              fonts.css, tokens.css, global.css
  test/                Vitest setup + fixtures
  App.tsx              AppRoutes + BrowserRouter App
  main.tsx             Entry: fonts, tokens, global CSS, render
tests/e2e/             Playwright shell + games tests
```

## Data flow & API rules

- **chess.com API goes through our proxy.** chess.com returns `403` to browser User-Agents, so
  the client never calls `api.chess.com` directly. It calls same-origin `/api/chesscom/...`.
  - Shared handler: `server/chesscom-proxy.ts` — allowlisted to
    `/api/chesscom/player/{username}/games/archives` and `.../games/YYYY/MM` only, GET only,
    with a server-side `User-Agent` and 10s timeout.
  - Local dev/preview: Vite plugin middleware in `vite.config.ts`.
  - Production adapter: `functions/api/chesscom/[[path]].ts` (Cloudflare Pages Function).
  - Never widen the proxy into an open proxy. Validate upstream archive URLs
    (`assertChesscomArchiveUrl`) and proxy paths (`assertProxyArchiveUrl`).
- **Local-first storage:** profile, games, and synced-month records live in IndexedDB via Dexie
  (`src/db/database.ts`, `src/db/repositories.ts`). No server-side user data.
- **Sync:** `syncChesscomGames` fetches the latest N archive months (default 6; options 3/6/12/all),
  always refreshes the latest month, skips already-synced older months, upserts games by `uuid`
  (fallback URL), and only keeps standard chess games involving the user.
- **PGN viewer:** parse with `chess.js`; moves carry before/after FEN; viewer supports buttons,
  keyboard (←/→, Home/End) and autoplay; board orientation follows the user's color.
- **Add tests** for new behavior; keep coverage ≥ 80% (lines, branches, functions, statements).

## Design system rules

- Source of truth: `docs/design/design-tokens.json`; CSS custom properties live in
  `docs/design/tokens.css` and `src/styles/tokens.css` (keep them in sync).
- **No raw hex values, ad-hoc spacing or radii in components.** Use tokens from `tokens.css`.
- Direction: **Clubhouse Editorial** — cream light default (`Clubhouse`), deep green-black dark
  (`Night Club`), coral for brand/active/review accents only.
- Severity is never color alone: use `SeverityBadge` (symbol `?` / `?!` / `??` + label + tint).
- Typography: Fraunces (display), Manrope (UI), Barlow Condensed (score/overlines),
  IBM Plex Mono (moves/evals). Do not add fonts without updating tokens and `fonts.css`.
- v1 is **purely UI/board**: no decorative 3D chess renders or stock imagery. Boards/arrows are
  CSS/SVG from tokens.
- Every screen must define loading, empty, error, partial, success and permission states
  (see `docs/design/DESIGN.md`).

## Engineering rules

- TypeScript strict; no `any`, no unused locals/params, handle indexed-access `undefined`.
- Functional components, immutable state updates, no mutation.
- Small focused files (roughly 200–400 lines; 800 max). Extract reusable primitives.
- Use the existing primitives in `src/components/ui/` before adding new ones.
- Accessibility: semantic landmarks, labels on icon-only buttons, visible focus (global
  `:focus-visible`), 44px touch targets, `aria-*` state, alt/aria-hidden for decorative SVG,
  respect `prefers-reduced-motion`, keep contrast AA.
- Security/privacy: no secrets or API keys in the client. Escape external text; never render
  untrusted URLs without host validation; keep the proxy allowlist strict.
- Do not edit `.opencode/opencode.json` or `assets/inspirations/` unless the task asks.
- Run `npm run verify`, `npm run build`, `npm run e2e`, and `npm run format:check` before
  claiming completion.

## Roadmap

- [x] Phase 0: scaffold, design tokens, primitives, PWA shell.
- [x] Phase 1: chess.com sync + proxy, IndexedDB library, filters, PGN game viewer.
- [ ] Phase 2: Stockfish WASM Web Worker analysis pipeline (eval math, classification, tags).
- [ ] Phase 3: Game review UI (eval chart, mistake cards, board arrows, line viewer).
- [ ] Phase 4: puzzle generation, lessons/themes, spaced repetition, review dashboard.
- [ ] Phase 5: progress charts, settings, backup export/import, accessibility/PWA polish.
