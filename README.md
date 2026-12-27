# Chess Shinpo

Turn your chess.com mistakes into lessons and puzzles.

A responsive, offline-capable PWA that imports your public chess.com games, analyzes your
mistakes locally with Stockfish, and builds a personal puzzle bank from the positions you got
wrong.

**Status:** Phase 5 complete — chess.com sync, local library and game viewer are joined by the
local Stockfish WASM analysis pipeline, the game review UI, the practice loop (puzzles,
spaced repetition, theme lessons, progress dashboard), and settings: account sync, analysis
depth and classification thresholds, System/Light/Dark appearance, persistent-storage request,
validated JSON backup export/import and clear-local-data, plus accessibility and PWA polish.

## What works now

- Connect a chess.com username (public games only, no login) and sync 3 / 6 / 12 / all months.
- Incremental sync: older months are skipped once fetched; the latest month refreshes.
- Games are stored locally in IndexedDB (Dexie) with dedupe by game id.
- Library filters by search, time control (bullet / blitz / rapid / daily), result
  (win / loss / draw), analysis status (all / analyzed / not analyzed) and date range, with an
  active-filter summary, clear action and a collapsible Filters panel on mobile. Game rows show
  compact analysis status chips and the header summarizes analyzed games.
- Responsive game viewer: board oriented to your color, last-move highlight, score sheet,
  first/prev/play/next/last controls, keyboard (←/→, Home/End), autoplay.
- Light “Clubhouse” and dark “Night Club” themes, installable PWA, offline shell.
- Local Stockfish 19 single-threaded WASM engine served from `public/engine/`, with a Web Worker
  UCI client and IndexedDB schema v2 (`analyses`, `moveEvals`, `evalCache`).
- Analysis pipeline: per-position FEN + depth evaluation cache, move classification
  (`brilliant`, `great`, `tricky`, `best`, `excellent`, `good`, `book`, `inaccuracy`, `mistake`,
  `miss`, `blunder`) combining win-percentage drop thresholds with opening-book and tactical
  heuristics, tactical mistake tags (`missed_mate`, `allowed_mate`, `missed_capture`,
  `allowed_capture`, `missed_fork`), and per-game progress, cancellation and resume.
- Batch analysis: select games in the library (or all unanalyzed games matching the current
  filters), pick Quick or Deep depth, and analyze them with up to three local engines in
  parallel (based on available hardware). Games already analyzed at that depth and thresholds
  are skipped, failures are reported without stopping the batch, and cancelling saves in-flight
  games as paused so the rest can resume later. The batch keeps running when you move between
  pages, with a compact running indicator in the header.
- Library analysis filter: All, Analyzed or Not analyzed, combinable with search, date, time
  control and result filters.
- Game review: choose Quick (depth 12) or Deep (depth 18) analysis, watch progress or cancel and
  resume later; review your own accuracy and mistake stats, an interactive evaluation chart,
  mistake cards with tags and explanations, classification marks in the move list, best-line
  tokens that preview positions, and green/red board arrows for the best move and your played
  mistake. Mistakes, mistake arrows, move-list marks, chart markers and summary stats are
  filtered to your moves only; opponent moves still power the evaluation curve and best lines.
- Practice loop (IndexedDB schema v3 with `puzzles` and `reviewEvents`):
  - Puzzle generation turns your inaccuracies, mistakes, misses and blunders into positions from your
    games, filtered by the user's color and tagged with mistake themes.
  - Spaced repetition schedules each puzzle with SM-2 style intervals (quick relearn after a
    miss, 1 → 6 → expanding days on success, mastery at 21 days).
  - Puzzle trainer with an interactive click-to-move board, legal-move hints, best-move arrow,
    played-mistake arrow, best-line feedback, theme filters, progress, and a session summary.
  - Lessons grouped by theme (Missed mate, Allowed mate, Missed capture, Allowed capture,
    Missed fork, Positional play) with concept notes, tips, your example positions, and a
    “Drill this theme” action.
  - Progress dashboard with average accuracy (last 10), blunder rate, puzzle solve stats,
    activity streak, accuracy trend chart, blunder rate by phase, theme mastery, and recent
    activity.
  - Meaningful Home dashboard: last-game summary (result, accuracy, delta, mistake counts,
    accuracy sparkline, review/analyze CTA), Today's review with weakest theme and solve stats,
    streak/analyzed counters, recent games list, and guided onboarding steps before the first
    sync.
- Settings & data controls (IndexedDB schema v4 with `settings`):
  - Chess.com account sync panel, analysis depth (Quick 12 / Deep 18) and classification
    thresholds (Excellent / Inaccuracy / Mistake / Miss / Blunder win % drop) with validation
    and restore-defaults; new analyses use these defaults.
  - Appearance preference: System (follows `prefers-color-scheme`), Light or Dark, persisted
    locally; device theme changes update immediately in System mode.
  - JSON backup export (games, analyses, puzzles, review history, settings; engine eval cache
    excluded) and validated import with a confirmation preview that replaces local data
    transactionally.
  - Clear all local data behind a focus-trapped confirmation dialog; optional persistent-storage
    request with usage/quota summary.
  - Accessibility/PWA polish: per-route document titles and screen-reader route announcements,
    focus-trapped modals with focus restoration, 44px compact touch targets, PWA manifest
    metadata and app shortcuts (Games, Puzzles, Progress).

## Quick start

```bash
npm install
npm run dev
```

```bash
npm run build      # production build + PWA service worker in dist/
npm run preview    # serve the production build (includes /api/chesscom proxy)
npm run verify     # typecheck + lint + tests with coverage
npm run e2e        # Playwright smoke tests (uses installed Chrome)
```

GitHub Actions runs the same checks on pushes to `main` and pull requests targeting `main`
(`.github/workflows/ci.yml`): formatting, typecheck, lint, unit/coverage tests, production build
and Playwright E2E tests.

## Deploy to Vercel

The repository is ready for Vercel (zero environment variables required). Vercel detects Vite,
builds with `npm run build`, serves `dist/`, and runs the `api/` serverless functions for the
same-origin `/api/chesscom/*` and `/api/lichess/*` proxies. `vercel.json` configures SPA deep-link
fallback, immutable hashed assets, no-cache service-worker files and baseline security headers.

**Git integration (recommended):**

1. Push the repository to GitHub.
2. In Vercel, choose **Add New → Project** and import the repository.
3. Keep the detected Vite settings (Build Command `npm run build`, Output Directory `dist`) and
   deploy. No environment variables are needed.

**Vercel CLI:**

```bash
npx vercel          # preview deployment
npx vercel --prod   # production deployment
```

After deploying, verify `/api/chesscom/player/<username>/games/archives` and
`/api/lichess/games/user/<username>?max=1` return JSON from the production domain.

## Architecture notes

**Local-first:** profile, games, analyses, puzzles, review history and sync state live in your
browser's IndexedDB. There are no accounts and no user database.

**Why a tiny proxy exists:** `api.chess.com` blocks browser User-Agents (`403`), so direct browser
requests fail CORS/preflight. The app calls same-origin `/api/chesscom/*`, which an allowlisted
handler forwards to chess.com with a server User-Agent:

- `server/chesscom-proxy.ts` — shared allowlisted handler (archives + monthly games only, GET,
  10s timeout, 404/429 pass-through).
- `server/lichess-proxy.ts` — shared allowlisted Lichess handler (`games/user/{username}` only,
  numeric `since`/`until`/`max`, GET, 15s timeout, 10 MB cap, no-store).
- `vite.config.ts` — mounts both handlers in dev and preview servers.
- `api/chesscom/player/[username]/games/archives.ts`,
  `api/chesscom/player/[username]/games/[year]/[month].ts` and
  `api/lichess/games/user/[username].ts` — Vercel Function adapters for production (the
  `server/vercel-request.ts` helper strips Vercel's internal route parameter from Lichess
  requests).
- `functions/api/chesscom/[[path]].ts` and `functions/api/lichess/[[path]].ts` — Cloudflare Pages
  Function adapters for production. Deploying to another host requires an equivalent serverless
  function for `/api/chesscom/*` and `/api/lichess/*`.

**Engine & license:** `public/engine/` contains the unmodified Stockfish.js `19.0.2`
“lite single-threaded” WASM build (`stockfish-19-lite-single.js` + `.wasm`). It needs no
`SharedArrayBuffer` or cross-origin isolation, so it runs on mobile Safari. Stockfish engine code
is GPLv3; see `public/engine/NOTICE.md` and `public/engine/Copying.txt` for source links and the
license. Analysis code lives in `src/features/analysis/` (`StockfishEngine` worker wrapper,
`eval` math/classification, `tags` heuristics, `analyzeGame` pipeline, `batchAnalysis`,
`useGameBatchAnalysis` and the app-level `BatchAnalysisProvider`), review UI in
`src/features/review/`, puzzle/lesson code in `src/features/puzzles/`, progress stats and
dashboard in `src/features/progress/`, settings/backup/storage code in
`src/features/settings/`, and storage helpers in `src/db/analysisRepositories.ts`,
`src/db/puzzleRepositories.ts` and `src/db/settingsRepositories.ts`.

## Design

The visual language — **Clubhouse Editorial** — lives in `docs/design/`:

- `DESIGN.md` — direction, tokens, components, screen specs, accessibility rules
- `design-tokens.json` — canonical token values
- `tokens.css` — CSS custom properties (also copied to `src/styles/tokens.css`)
- `design-preview.html` — self-contained interactive style preview (light, dark, screens)

Preview: open `docs/design/design-preview.html` in a browser (`?theme=dark` for Night Club).

## Privacy

Game data and analysis stay on your device. The proxy is stateless and only fetches public
chess.com API responses; it stores nothing.
