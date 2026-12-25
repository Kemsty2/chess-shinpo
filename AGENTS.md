# Chess Shinpo — Agent Guide

Chess Shinpo is a phone-first PWA that imports your public chess.com games, analyzes your
mistakes locally with Stockfish, and turns them into lessons and puzzles.

**Current milestone: Phase 0 — scaffold, design tokens, primitives, PWA shell.**

## Commands

Run from the project root:

| Command                                   | Purpose                                                                                               |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `npm run dev`                             | Vite dev server                                                                                       |
| `npm run build`                           | Typecheck + production build (`dist/`) with PWA service worker                                        |
| `npm run preview`                         | Serve the production build locally                                                                    |
| `npm run typecheck`                       | `tsc --noEmit`                                                                                        |
| `npm run lint`                            | ESLint (flat config)                                                                                  |
| `npm run format` / `npm run format:check` | Prettier                                                                                              |
| `npm test`                                | Vitest unit/integration tests                                                                         |
| `npm run test:coverage`                   | Vitest + V8 coverage (80% thresholds enforced)                                                        |
| `npm run e2e`                             | Playwright smoke tests against the production preview (uses installed Chrome via `channel: 'chrome'`) |
| `npm run verify`                          | typecheck + lint + test:coverage                                                                      |

Notes:

- `npm run e2e` starts its own `vite preview` on `127.0.0.1:4173`; tests cover desktop navigation,
  theme toggle, mobile bottom nav and offline shell reload.
- On this Windows machine, if the `npm` shim is unavailable in bash, run
  `node "C:/Program Files/nodejs/node_modules/npm/bin/npm-cli.js" run <script>`.

## Stack

- Vite 8, React 19, TypeScript 6 (strict, including `noUncheckedIndexedAccess`)
- React Router 7
- CSS Modules + CSS custom properties (no UI kit, no Tailwind)
- Self-hosted fonts via `@fontsource` packages (latin woff2 only)
- `vite-plugin-pwa` (Workbox `generateSW`, `registerType: 'autoUpdate'`)
- Vitest + Testing Library + jsdom; Playwright (`@playwright/test`)

## Structure

```
docs/design/           DESIGN.md, design-tokens.json, tokens.css, design-preview.html
public/                favicon.svg, icons/ (192, 512, maskable 512, apple-touch 180)
src/
  app/                 AppShell, theme provider/toggle, routing shell styles
  components/
    brand/             Logo mark + wordmark
    ui/                Button, IconButton, SeverityBadge, Card, Chip, Pill,
                       ProgressBar, Feedback (Skeleton/EmptyState/ErrorState), PageHeader, icons
  pages/               HomePage + placeholder Games/Puzzles/Progress/404
  styles/              fonts.css, tokens.css, global.css
  test/                Vitest setup
  App.tsx              AppRoutes + BrowserRouter App
  main.tsx             Entry: fonts, tokens, global CSS, render
tests/e2e/             Playwright shell tests
```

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
- Tests required for new behavior; keep coverage ≥ 80% (lines, branches, functions, statements).
- Security/privacy: v1 is local-only; no secrets or API keys in the client. chess.com API is
  public/CORS-open; validate and escape external text/URLs. Do not log sensitive data.
- Do not edit `.opencode/opencode.json` or `assets/inspirations/` unless the task asks.

## Roadmap (see the implementation plan)

1. Phase 1: chess.com public API sync + IndexedDB (Dexie) + game viewer (chess.js, board).
2. Phase 2: Stockfish WASM Web Worker analysis pipeline (eval math, classification, tags).
3. Phase 3: Game review UI (eval chart, mistake cards, board arrows, line viewer).
4. Phase 4: puzzle generation, lessons/themes, spaced repetition, review dashboard.
5. Phase 5: progress charts, settings, backup export/import, accessibility/PWA polish.
