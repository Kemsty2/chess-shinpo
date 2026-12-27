# Chess Shinpo — Agent Guide

Chess Shinpo is a phone-first PWA that imports your chess.com and Lichess games (or PGN exports
from En Croissant and other apps), analyzes your mistakes locally with Stockfish, and turns them
into lessons and puzzles.

**Current milestone: Phase 5 complete plus multi-source import — settings (chess.com/Lichess
accounts, analysis depth and classification thresholds, System/Light/Dark theme, persistent
storage), validated JSON backup export/import with confirmation, clear local data,
accessibility/PWA polish, and Lichess sync + PGN file import.**

## Commands

Run from the project root:

| Command                                   | Purpose                                                                                               |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `npm run dev`                             | Vite dev server (includes the `/api/chesscom` and `/api/lichess` proxy middleware)                    |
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
  game viewer flow, real Stockfish analysis/review, real Stockfish batch analysis, and the
  analyze → puzzle trainer → lessons → progress persistence flow. Do not run two
  preview/e2e/dev servers for this project simultaneously — Vite's command lock rejects a
  second server unless you pass `--bypass-lock`.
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
server/                chesscom-proxy.ts, lichess-proxy.ts, llm-proxy.ts, vercel-request.ts + tests
                       (allowlisted fetch proxies, server-side LLM proxy, Vercel request normalization)
api/chesscom/player/[username]/games/archives.ts
api/chesscom/player/[username]/games/[year]/[month].ts
api/lichess/games/user/[username].ts   Vercel Function route adapters for the proxies
api/llm/generate-puzzles.ts          Vercel Function adapter for AI coach generation
functions/api/chesscom/[[path]].ts   Cloudflare Pages Function adapter for chess.com proxy
functions/api/lichess/[[path]].ts    Cloudflare Pages Function adapter for Lichess proxy
functions/api/llm/[[path]].ts        Cloudflare Pages Function adapter for LLM proxy
vercel.json            Vercel build/output, SPA fallback, cache and security headers
.vercelignore          Files excluded from Vercel CLI uploads
.github/workflows/ci.yml   GitHub Actions CI on main (format, verify, build, Playwright E2E)
                           plus gated Vercel production deploy on main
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
    import/            chess.com client + mapper + sync + SyncPanel, Lichess client +
                       mapper + syncLichess + LichessSyncPanel, PGN importer +
                       PgnImportPanel, ImportPanel (Chess.com/Lichess/PGN tabs)
    games/             GamesPage (library + filters + batch selection), BatchAnalysisPanel,
                       GameDetailPage (live game/analysis/settings query), GameViewer,
                       MoveList (classification marks), pgn parser, formatting helpers
    analysis/          Stockfish WASM worker wrapper, UCI/FEN helpers, eval math,
                       classification, mistake tags, resumable analyzeGame pipeline,
                       batchAnalysis runner + concurrency/provider/context + useGameBatchAnalysis
    review/            review helpers (eval formatting/series, best lines, mistake copy),
                       useGameAnalysis, ReviewPanel (trigger/progress/cancel/resume, stats,
                       chart), EvalBar, EvalChart, MistakeCard, LineViewer
    puzzles/           puzzle types/themes, generation, answer/legal-move helpers, SM-2
                       schedule, theme summaries, lesson content, usePuzzleLibrary,
                       PracticeTabs, PuzzlesPage/PuzzleTrainer (single- and multi-move),
                       LessonsPage/LessonDetailPage
    coach/             weakness profile builder, generation client, chess.js puzzle
                       validation, generated lesson repositories, CoachPanel,
                       GeneratedLessonPage (AI lesson route)
    progress/          stats helpers (accuracy trend, blunder rate by phase, streak,
                       recent activity), ProgressPage, TrendChart
    settings/          settings model/validation, useSettings, SettingsPage,
                       BackupSection (JSON export/import), StorageSection (persistent
                       storage), ClearDataSection, backup.ts, storage.ts
  i18n/                typed i18n runtime: en source catalog, fr catalog, persisted locale,
                       useI18n() hook and non-hook t() for pure helpers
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
  - Production adapters: `functions/api/chesscom/[[path]].ts` (Cloudflare Pages Function) and the
    `api/chesscom/player/[username]/games/...` route files (Vercel Functions); both delegate to
    the shared handler so the allowlist stays identical. Keep `.js` import extensions in `api/`
    files because Vercel runs them as Node ESM without bundling local imports.
  - Never widen the proxy into an open proxy. Validate upstream archive URLs
    (`assertChesscomArchiveUrl`) and proxy paths (`assertProxyArchiveUrl`).
- **Lichess API also goes through our proxy.** The client calls same-origin `/api/lichess/...`.
  - Shared handler: `server/lichess-proxy.ts` — GET only, allowlisted to
    `/api/lichess/games/user/{username}` with numeric `since`/`until`/`max` params (`until`
    requires `since`; `max` defaults to and is capped at 1000; upstream responses capped at
    10 MB), fixed upstream NDJSON options (`pgnInJson=true`, `opening=true`, `finished=true`,
    clocks/evals off), server-side `User-Agent`, 15s timeout, `no-store`.
  - Local dev/preview: Vite plugin middleware in `vite.config.ts`; production adapters:
    `functions/api/lichess/[[path]].ts` (Cloudflare) and `api/lichess/games/user/[username].ts`
    (Vercel). Never widen it into an open proxy.
- **Local-first storage:** profile, games, and synced-month records live in IndexedDB via Dexie
  (`src/db/database.ts`, `src/db/repositories.ts`). No server-side user data. `GameEntity.source`
  (`chesscom | lichess | pgn`, optional for legacy rows) tags each game; `ProfileEntity` can hold
  `chesscomUsername` (empty when unlinked) and `lichessUsername` + `lichessLastSyncedAt`.
- **Sync:** `syncChesscomGames` fetches the latest N archive months (default 6; options 3/6/12/all),
  always refreshes the latest month, skips already-synced older months, upserts games by `uuid`
  (fallback URL), and only keeps standard chess games involving the user. `syncLichessGames`
  requests games since the start of the selected calendar-month range (or all-time), up to 1000
  most recent, maps NDJSON records to `lichess:<id>` keys (standard chess only;
  aborted/variant/other-player games skipped; speed → bullet/blitz/rapid/daily), and upserts
  them. `listLibraryGames`/`getLibraryGameCount` cover every source for the library, home and
  sync totals.
- **PGN import (En Croissant and other apps):** En Croissant exports games as PGN. `pgnImport.ts`
  splits single/multi-game PGN (`splitPgnGames`), validates moves with `chess.js`, skips variants,
  custom setups, incomplete results, illegal/missing moves, caps files at 5 MB (UTF-8 bytes) /
  1000 games (checked incrementally while splitting),
  maps headers (players, ratings, result, date, time control → time class, ECO/opening, rated),
  derives stable `pgn:<hash>` ids for dedupe, keeps only allowlisted https chess-site URLs, and
  uses an optional username to auto-detect color (fallback side White/Black). Import history has
  no sync-month rows.
- **Import UI:** `ImportPanel` provides accessible tabs (`Chess.com`, `Lichess`, `PGN file`) used
  by GamesPage and SettingsPage; GamePage lists the whole library across sources. Games/settings
  copy and account handles use `profileHandles`.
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
  `failed`. Classification labels: `brilliant`, `great`, `tricky`, `best`, `excellent`, `good`,
  `book`, `inaccuracy`, `mistake`, `miss`, `blunder`. Win% drop thresholds default to
  excellent 2 / inaccuracy 10 / mistake 20 / miss 25 / blunder 30; Book uses a compact built-in
  opening book, Miss detects missed wins/mates, and Brilliant/Great/Tricky use chess.js tactical
  heuristics (sacrifice, fork/material gain/promotion, safe sacrifice/fork). Tags only apply to
  severe moves (inaccuracy/mistake/miss/blunder). Move rows persist the best-play `bestLine`
  (engine PV in UCI) for the review line viewer. Analysis summaries (`accuracy`, `averageCpLoss`,
  `counts`) are computed from the library user's moves only; all move rows are still stored for
  evaluation charts and best lines.
- **Batch analysis:** `BatchAnalysisProvider` (`features/analysis/BatchAnalysisProvider.tsx` +
  `batchAnalysisContext.ts`) wraps `AppRoutes` so a batch keeps running across page navigation
  and exposes its state to `GamesPage` and the AppShell running indicator. `GamesPage` toggles
  selection mode (row checkboxes, select page/unanalyzed, depth picker, live progress with a
  coarse live region, cancel, result/failure summary) and shows per-row status via
  `analysisStatusLabel` (persisted `running` rows read as paused unless the active batch is on
  that game). `analyzeGameBatch` (`features/analysis/batchAnalysis.ts`) runs up to
  `pickBatchConcurrency()` (max 3) games in parallel with an engine pool, wraps each game's
  metadata reads and run in per-game error handling, and skips games whose analysis is complete
  and matches depth + thresholds (including parsed-move and move-row integrity via shared
  `isGameAnalysisUpToDate`) unless `force` is set. On abort it marks only the in-flight games
  `cancelled`; unstarted games remain untouched so a later batch resumes them.
  `useGameBatchAnalysis` owns the worker pool/abort lifecycle and disposes every engine on
  unmount. Library analysis filter (`All | Analyzed | Not analyzed`) is implemented in
  `filterGames` using the persisted analyses map; "Select unanalyzed" checks persisted completion
  at the chosen depth and thresholds.
- **Game review:** `GameDetailPage` live-queries the game, its `analyses` row and `moveEvals`;
  `GameViewer` defaults to the Review tab (analyze CTA when missing, progress/cancel/resume,
  accuracy stats, eval chart, mistake cards), with Moves (classification marks) and Mistakes
  tabs. Mistake cards, the Mistakes tab, mistake counts/accuracy stats (`summarizeMovesForSide`),
  error chart markers, move-list marks and the red mistake arrow are scoped to the user's color;
  opponent rows remain in moveEvals for the eval chart and best-line previews. Selecting a move
  highlights the best move (green arrow) and the user's played severe mistake (red arrow) on the
  board; best-line tokens can preview positions on the board. Stored evals are side-to-move POV;
  `features/review/review.ts` converts to White POV for the eval bar/chart.
- **Games page UX:** library filters live in a single filter card with search plus a mobile
  Filters disclosure (advanced filter count badge, `aria-expanded`/`aria-controls`), active-filter
  Clear button, and analysis count summary. Game rows show result/opponent meta, date/color and a
  compact status chip (not analyzed / analyzed / paused / failed / analyzing) with a compact
  mobile row layout and inset focus ring; touch targets are 44px. Batch-related tests in
  `GamesPage.test.tsx` run the real local pipeline and raise the file's Vitest timeout via
  `vi.setConfig`.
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
- **AI coach generation:** `features/coach/weaknessProfile.ts` builds an aggregate profile from
  done analyses + user move evals + game openings; raw PGNs/positions are never sent.
  Generated text is localized in every supported UI locale: the client sends `locales` (en + fr)
  and the proxy requests a `translations` entry per locale; `coachLessons`/generated `puzzles`
  store those maps and the UI renders the active locale's text (legacy single-language rows fall
  back to their primary fields).
  `CoachPanel` posts the aggregate profile to `/api/llm/generate-puzzles`
  (`server/llm-proxy.ts`, OpenAI-compatible chat completions configured by server env
  `LLM_API_KEY`/`LLM_BASE_URL`/`LLM_MODEL` plus optional
  `LLM_MAX_TOKENS`/`LLM_TIMEOUT_MS`/`LLM_REASONING_EFFORT` (`LLM_MAX_TOKENS` defaults to 16384
  because Gemini 3 thinking tokens count toward it; Gemini 3 models default to
  `reasoning_effort: low` to avoid ~8192-token medium thinking delays), or `GEMINI_API_KEY` which
  defaults to Gemini's OpenAI-compatible endpoint and `gemini-2.5-flash`;
  never put API keys in the client). The proxy caps
  sizes, validates request/response shapes and caches nothing. The client strictly validates every
  returned puzzle with chess.js (`validate.ts`: legal FEN, no pawns on rank 1/8, kings present,
  side not to move not in check, legal solution line, per-puzzle random 1-5 move length sent in
  `moveCounts` and respected by the prompt/normalizer, mate themes end in checkmate), dedupes
  positions against existing puzzles, stores generated rows in
  `puzzles` (`origin: 'generated'`, `gameId: 'generated'`, `bestLine` is the full solution line,
  optional `title`/`explanation`/`difficulty`/`lessonId`) and a `coachLessons` row (DB v8). AI
  lesson route is `/lessons/ai/:lessonId`; its “Practice these puzzles” link uses
  `/puzzles/play?lesson=<id>`. Completed game reviews render `GameAiPuzzles`, which builds a
  profile scoped to that one game (`buildGameWeaknessProfile`) and generates 1-2 puzzles via the
  same endpoint; the stored lesson carries an optional `gameId` so it is listed in the review
  (the game id is stored locally only and never sent to the LLM). `PuzzleTrainer` supports multi-move generated puzzles by
  accepting solver moves on even plies and auto-playing opponent replies from `bestLine`; game
  puzzles remain single-move. Generated puzzles participate in the same SRS queue/theme filters;
  existing theme lesson cards/examples on `LessonsPage`/`LessonDetailPage` filter out
  `origin === 'generated'` so “your mistakes” stats stay game-based. Backups include
  `coachLessons` (optional section for older files) and generated puzzle fields.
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
reviewEvents, settings`; `evalCache` is excluded and cleared on import. New optional fields
  (`game.source`, `profile.lichessUsername` / `lichessLastSyncedAt`, empty chess.com username for
  Lichess-only profiles) remain schema v1 and legacy rows without a source are accepted. Usernames
  are normalized and game/sync-month URLs must be https chess.com or lichess.org hosts (or empty
  for games). `parseBackup` /
  `importBackupFile` strictly validate every row and strip unknown fields; `applyBackup`
  replaces local data in one transaction after confirmation; `clearAllData` clears every table.
  Export/import goes through `downloadTextFile` (Blob + anchor) and a hidden file input.
- **Localization:** all user-facing copy goes through `src/i18n` (`useI18n()` in components,
  non-hook `t()` in pure helpers). English (`en`) is the source catalog; French (`fr`) is
  type-checked against its shape. The language selector is available in the app header on every
  page and in Settings, and persists under
  `chess-shinpo:locale`, updating `<html lang>`. To add a language, create
  `src/i18n/locales/<code>/`, register it in `src/i18n/runtime.ts` (`LOCALES`, `Locale`) and
  the fr/en catalog index.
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
