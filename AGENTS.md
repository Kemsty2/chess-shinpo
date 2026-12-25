# Chess Shinpo — Agent Guide

Chess Shinpo is a phone-first PWA that imports your public chess.com games, analyzes your
mistakes locally with Stockfish, and turns them into lessons and puzzles.

**Current milestone: Phase 5 complete — settings (chess.com account, analysis depth and
classification thresholds, System/Light/Dark theme, persistent storage), validated JSON backup
export/import with confirmation, clear local data, and accessibility/PWA polish (route titles and
announcer, focus-trapped dialogs, PWA manifest shortcuts/metadata). All roadmap phases done;
next work is maintenance and v1 release polish.**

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
  theme toggle, mobile bottom nav, offline shell reload, a mocked chess.com sync → filter →
  game viewer flow, real Stockfish analysis/review, and the analyze → puzzle trainer → lessons →
  progress persistence flow. Do not run two preview/e2e/dev servers for this project
  simultaneously — Vite's command lock rejects a second server unless you pass `--bypass-lock`.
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
public/                favicon.svg, icons/ (192, 512, maskable 512, apple-touch 180),
                       engine/ (Stockfish 19 lite single-threaded WASM + GPLv3 notice)
server/                chesscom-proxy.ts + tests (allowlisted chess.com fetch proxy)
functions/api/chesscom/[[path]].ts   Cloudflare Pages Function adapter for the proxy
src/
  app/                 AppShell, theme provider/toggle, routing shell styles
  components/
    brand/             Logo mark + wordmark
    chess/             Board + board-utils (FEN → squares, orientation, SVG arrow geometry)
    ui/                Button, IconButton, SeverityBadge, Card, Chip, Pill,
                       ProgressBar, Feedback (Skeleton/EmptyState/ErrorState), PageHeader, icons
  db/                  Dexie database schema (v4) + repositories
                       (profile, games, syncMonths, analyses, moveEvals, evalCache,
                       puzzles, reviewEvents, settings)
  features/
    import/            chess.com client, game mapper, sync service, SyncPanel
    games/             GamesPage (library + filters), GameDetailPage (live game/analysis/
                       settings query), GameViewer, MoveList (classification marks), pgn
                       parser, formatting helpers
    analysis/          Stockfish WASM worker wrapper, UCI/FEN helpers, eval math,
                       classification, mistake tags, resumable analyzeGame pipeline
    review/            review helpers (eval formatting/series, best lines, mistake copy),
                       useGameAnalysis, ReviewPanel (trigger/progress/cancel/resume, stats,
                       chart), EvalBar, EvalChart, MistakeCard, LineViewer
    puzzles/           puzzle types/themes, generation, answer/legal-move helpers, SM-2
                       schedule, theme summaries, lesson content, usePuzzleLibrary,
                       PracticeTabs, PuzzlesPage/PuzzleTrainer, LessonsPage/LessonDetailPage
    progress/          stats helpers (accuracy trend, blunder rate by phase, streak,
                       recent activity), ProgressPage, TrendChart
    settings/          settings model/validation, useSettings, SettingsPage,
                       BackupSection (JSON export/import), StorageSection (persistent
                       storage), ClearDataSection, backup.ts, storage.ts
  lib/                 shared helpers (abort errors, downloadTextFile)
  pages/               HomePage + 404
  styles/              fonts.css, tokens.css, global.css
  test/                Vitest setup + fixtures
  app/routes.ts        route document titles + screen-reader route announcements
  App.tsx              AppRoutes + BrowserRouter App
  main.tsx             Entry: fonts, tokens, global CSS, render
tests/e2e/             Playwright shell, games, review, practice, settings and real-engine smoke tests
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
- **PGN viewer:** parse with `chess.js`; moves carry before/after FEN (and UCI); viewer supports
  buttons, keyboard (←/→, Home/End) and autoplay; board orientation follows the user's color.
- **Engine analysis:** served from `public/engine/stockfish-19-lite-single.{js,wasm}` (Stockfish
  19.0.2 lite single-threaded; no SharedArrayBuffer/COOP-COEP; GPLv3 notice in
  `public/engine/NOTICE.md`). Do not swap to a multi-threaded build without adding cross-origin
  isolation headers. Engine output is treated as side-to-move POV; normalize FENs (`fen.ts`),
  handle checkmate/draw terminals with `chess.js` before calling the engine, cache by
  normalized FEN + depth in `evalCache`, and persist each analyzed move + analysis progress as
  it completes. `analyzeGame` skips completed same-depth analyses, resumes cancelled/failed runs
  from saved rows/cache, marks aborts `cancelled` (game stays `pending`), and marks failures
  `failed`. Classification defaults: win% drop 10 / 20 / 30 → inaccuracy / mistake / blunder;
  engine best move is always `best`; tags only apply to inaccuracy/mistake/blunder. Move rows
  persist the best-play `bestLine` (engine PV in UCI) for the review line viewer.
- **Game review:** `GameDetailPage` live-queries the game, its `analyses` row and `moveEvals`;
  `GameViewer` defaults to the Review tab (analyze CTA when missing, progress/cancel/resume,
  accuracy stats, eval chart, mistake cards), with Moves (classification marks) and Mistakes
  tabs. Selecting a move highlights the best move (green arrow) and the played severe mistake
  (red arrow) on the board; best-line tokens can preview positions on the board. Stored evals
  are side-to-move POV; `features/review/review.ts` converts to White POV for the eval bar/chart.
- **Puzzles & spaced repetition:** `analyzeGame` rebuilds a game's puzzles from completed
  analysis (`syncPuzzlesForGame`), so `puzzles` rows are derived data keyed `${gameId}:${ply}`;
  unchanged puzzles keep their scheduling, changed ones reset. Only the user's severe moves
  with a best move different from the played move become puzzles. Themes map mistake tags to
  `missed_mate | allowed_mate | missed_capture | allowed_capture | missed_fork | positional`.
  `features/puzzles/srs.ts` schedules reviews (SM-2 style: again → 10-minute relearn, good →
  1 → 6 → interval × ease days, ease bounds 1.3–3.0, mastery at 21 days). Answering a puzzle
  records a `reviewEvents` row and updates the puzzle via `recordPuzzleReview`; `usePuzzleLibrary`
  backfills puzzles from completed analyses and live-queries the library. The trainer board is
  interactive (click a piece, then a legal destination; auto-queen promotion); never expose
  arrows before an answer.
- **Lessons & progress:** lesson themes aggregate puzzles by weighted win% loss with mastery,
  due count and up to four example boards; lesson content lives in `lessonContent.ts`.
  Progress stats (`features/progress/stats.ts`) are pure helpers over analyses/games/moveEvals/
  puzzles/reviewEvents: average accuracy of the last 10 games, blunder rate over the user's
  moves, puzzle solve rate, consecutive active days, blunder rate by phase (opening ≤10,
  middlegame 11–30, endgame ≥31), and recent activity. Home (`features/home/homeData.ts` +
  widgets) shows onboarding steps when empty, or a dashboard with the last game (result,
  accuracy, delta vs previous analyzed game, mistake summary, accuracy sparkline, review/analyze
  CTA), Today's review (due count, weakest theme, solve attempts), streak/analyzed stats, and
  recent games with links into the review.
- **Settings & backup:** `settings` IndexedDB table (`id: 'local'`) stores analysis depth and
  classification thresholds; `getSettings` falls back to defaults if missing/corrupt.
  `GameDetailPage` loads settings with the game analysis and passes them into `GameViewer`
  (`useGameAnalysis` applies thresholds, `ReviewPanel` defaults to the saved depth). Theme
  preference (`light | dark | system`) lives in localStorage under `chess-shinpo:theme`;
  `ThemeProvider` resolves `system` via `prefers-color-scheme` and listens for changes.
  Backup format (`features/settings/backup.ts`): JSON `{ app: 'chess-shinpo', schemaVersion: 1,
exportedAt, data }` with `profile, games, syncMonths, analyses, moveEvals, puzzles,
reviewEvents, settings`; `evalCache` is excluded and cleared on import. `parseBackup` /
  `importBackupFile` strictly validate every row and strip unknown fields; `applyBackup`
  replaces local data in one transaction after confirmation; `clearAllData` clears every table.
  Export/import goes through `downloadTextFile` (Blob + anchor) and a hidden file input.
- **Dialogs & accessibility:** use `components/ui/Dialog` for confirmation modals (portal,
  `role="dialog"`, `aria-modal`, Escape/close/scrim, focus trap, focus restoration). `AppShell`
  sets `document.title` and announces route changes via `app/routes.ts`. Header has a Settings
  icon link; keep 44px touch targets on compact controls.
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
- [x] Phase 2: Stockfish WASM Web Worker analysis pipeline (eval math, classification, tags).
- [x] Phase 3: Game review UI (eval chart, mistake cards, board arrows, line viewer).
- [x] Phase 4: puzzle generation, lessons/themes, spaced repetition, review dashboard.
- [x] Phase 5: settings, backup export/import, accessibility/PWA polish.
