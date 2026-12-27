# Chess Shinpo

**Turn your chess mistakes into a personal training plan.**

Chess Shinpo is a phone-first, offline-capable chess improvement app. Import your games from
chess.com, Lichess or a PGN file, let Stockfish analyze them locally in your browser, then
review your mistakes and practice them as puzzles and lessons built from your own positions.

No account. No upload of your games. No generic puzzle mill — just the exact moments you got
wrong.

## Why Chess Shinpo

- **Your games, not someone else's.** Every puzzle and lesson comes from positions you actually
  played.
- **Private by design.** Games, analysis and training history stay in your browser. Analysis runs
  locally with a Stockfish WebAssembly engine.
- **A complete improvement loop.** Import → analyze → review → drill → track progress, in one
  installable app that works offline.
- **Built for a phone first.** Tap and scroll friendly, installable as a PWA, with light and dark
  themes.

## How it works

1. **Bring in your games** — connect a public chess.com username, sync Lichess games, or import
   PGN exports (from En Croissant or other apps).
2. **Analyze your play** — run Quick (depth 12) or Deep (depth 18) Stockfish analysis on one game
   or a whole batch.
3. **Understand your mistakes** — review accuracy, evaluation swings, blunder cards, best lines
   and board arrows that show what you played and what you should have played.
4. **Practice what you missed** — Chess Shinpo turns your inaccuracies, mistakes, misses and blunders
   into a personal puzzle bank with spaced repetition, theme lessons and optional AI-generated
   lessons.
5. **Watch improvement add up** — track accuracy trends, blunder rates by game phase, puzzle
   solve rate, streaks and theme mastery.

## What's inside

### Import and library

- chess.com public game sync (3 / 6 / 12 months or all), with incremental updates.
- Lichess game sync for a chosen month range or all-time.
- PGN import for single or multi-game files, with validation and duplicate detection.
- Local game library with search, time control, result, date and analysis-status filters.
- Responsive game viewer with keyboard/play controls and an installable offline PWA shell.

### Local Stockfish analysis

- Bundled Stockfish 19 WASM engine — no server, no API key, no SharedArrayBuffer requirement.
- Move classification: brilliant, great, tricky, best, excellent, good, book, inaccuracy,
  mistake, miss and blunder.
- Tactical mistake tags (missed mate, allowed mate, missed capture, allowed capture, missed fork).
- Batch analysis with parallel local engines, skip-already-analyzed logic, cancellation and resume.

### Review and insights

- Per-game review with accuracy stats, interactive evaluation chart, mistake cards, move-list
  marks and best-line previews.
- Mistakes, arrows, chart markers and stats are scoped to your moves, so the feedback stays
  personal.
- Progress dashboard with accuracy trend, blunder rate by phase, puzzle solve stats, theme
  mastery, activity streak and recent games.
- Home dashboard showing your latest game, today's review queue and suggested next steps.

### Practice and AI coach

- Personal puzzle bank generated from your severe mistakes, tagged by theme.
- Spaced repetition (SM-2 style) with due reviews, mastery tracking and a session summary.
- Theme lessons with explanations, tips, example positions and one-tap drilling.
- Optional AI coach: aggregate weaknesses are sent to a server-side LLM proxy to generate
  tailored lessons and 1–5 move puzzles, validated locally with chess.js and stored with your
  library. Multi-move puzzles auto-play opponent replies.
- Review-specific AI puzzles for a completed game, linked back to that game's AI lesson.

### Settings and data ownership

- Analysis depth and classification thresholds you can tune, with restore-to-defaults.
- System / Light / Dark appearance, synced to your device preference.
- Validated JSON backup export and import, clear local data, and optional persistent-storage
  request.
- English and French interface.
- Accessibility-minded UI: semantic landmarks, focus-trapped dialogs, keyboard support, 44px
  touch targets and reduced-motion support.

## Privacy

Chess Shinpo is local-first:

- Your profile, games, analyses, puzzles, review history and settings live in your browser's
  IndexedDB.
- The chess.com and Lichess sync proxies are stateless and only pass through public API
  responses; they store nothing.
- AI coach generation is opt-in. When you generate a lesson, only aggregate weakness statistics
  (theme/mistake counts, phase blunder rates, opening accuracy) are sent to the configured LLM
  provider. Raw PGNs, moves and board positions never leave your device.
- No API keys are exposed to the client.

## Optional AI coach setup

The AI coach uses a server-side proxy at `/api/llm/generate-puzzles` that forwards to any
OpenAI-compatible chat completions API. Without a key, the rest of the app works normally and the
coach shows a configuration message.

Set these server-side variables (for example in `.env.local` or your hosting dashboard; see
`.env.example`):

| Variable               | Purpose                                                                                         |
| ---------------------- | ----------------------------------------------------------------------------------------------- |
| `LLM_API_KEY`          | API key (falls back to `OPENAI_API_KEY`, then `GEMINI_API_KEY`).                                |
| `LLM_BASE_URL`         | Base URL (falls back to `OPENAI_BASE_URL`, default OpenAI v1).                                  |
| `LLM_MODEL`            | Model name (falls back to `OPENAI_MODEL`, default `gpt-4o-mini`).                               |
| `LLM_MAX_TOKENS`       | Optional output budget, thinking tokens included (default `16384`, max `32768`).                |
| `LLM_TIMEOUT_MS`       | Optional request timeout in milliseconds (default `180000`, max `600000`).                      |
| `LLM_REASONING_EFFORT` | Optional `low`/`medium`/`high`; Gemini 3 models default to `low` to avoid long thinking delays. |
| `GEMINI_API_KEY`       | Shortcut: with no generic key, uses Gemini's OpenAI-compatible endpoint and `gemini-2.5-flash`. |

Minimal Gemini example:

```bash
GEMINI_API_KEY=your-gemini-api-key
```

Or configure explicitly:

```bash
LLM_API_KEY=your-gemini-api-key
LLM_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai
LLM_MODEL=gemini-2.5-flash
```

## Run locally

```bash
npm install
npm run dev
```

Production and quality checks:

```bash
npm run build          # typecheck + production build with PWA service worker
npm run preview        # serve the production build locally
npm run verify         # typecheck + lint + unit tests with coverage
npm run e2e            # Playwright end-to-end tests (uses installed Chrome)
npm run format:check   # Prettier check
```

## Deploy

The app is ready for Vercel: it builds with `npm run build`, serves `dist/`, and exposes
same-origin serverless functions for `/api/chesscom/*`, `/api/lichess/*` and `/api/llm/*`
(set the optional `LLM_*` variables to enable AI coach generation). `vercel.json` handles SPA
deep links, asset caching, service-worker no-cache headers and baseline security headers.

Production deployments are triggered by CI: a push to `main` runs formatting, verification,
production build and Playwright tests first, then deploys to Vercel from the CI workflow.
Add a `VERCEL_TOKEN` repository secret (a Vercel access token) so the deploy job can run.
`VERCEL_ORG_ID` and `VERCEL_PROJECT_ID` secrets are optional and default to the linked
project in `.vercel/project.json`.

```bash
npx vercel          # preview deployment
```

Cloudflare Pages adapters live under `functions/api/`.

## Project docs

- `AGENTS.md` — contributor guide, architecture and data-flow rules.
- `docs/design/DESIGN.md` — Clubhouse Editorial design system, tokens and screen specs.
- `docs/design/design-preview.html` — interactive design preview.
- `public/engine/NOTICE.md` — Stockfish GPLv3 notice and source links.
