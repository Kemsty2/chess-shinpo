# Chess Shinpo — Design System

**Direction:** Clubhouse Editorial — a warm cream/forest-green chess club UI with coral active
states and condensed scoreboard typography. Light theme is the default; dark theme is the
"Night Club" variant.

**Version:** 0.1.0 · **Scope:** v1 PWA, purely UI/board (no decorative 3D piece renders).

Canonical files:

- `design-tokens.json` — source of truth for token values
- `tokens.css` — CSS custom properties generated from the tokens (copy into `src/styles/tokens.css` at scaffold time)
- `design-preview.html` — self-contained style tile + component + screen preview

---

## 1. Inspiration synthesis

| Reference                                                      | What we take                                                                                                                                                                                                               | What we leave                                                                                  |
| -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `assets/inspirations/inspo2.mp4` (green chess club app)        | Cream/forest-green/coral palette, serif display headings, 24–28px rounded cards, pill segmented controls, circular outlined icon buttons, coral active pills/circles, pill bottom nav, soft loading mark, generous spacing | 3D glossy chess-piece renders, pricing/commerce screens, photographic hero imagery             |
| `assets/inspirations/inspo1.png` (monochrome sports editorial) | Condensed uppercase scoreboard numerals, heavy ink feature cards with cream text, big stat hierarchy, compact bordered list rows, black/bold severity stamps, structured dashboard                                         | Pure monochrome palette, newspaper-photo avatars, black block as the only active-tab treatment |

The result: **inspo2's warmth and shape language** for the shell, navigation, cards and
typography; **inspo1's scoreboard clarity** for accuracy, evaluations, mistake stamps and
progress.

---

## 2. Design contract

| Item             | Decision                                                                                                                                    |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Surface          | Responsive PWA; phone-first, desktop review workbench second                                                                                |
| User job         | "What did I get wrong in my last game, and what do I practice now?"                                                                         |
| Primary actions  | **Review latest game** (Home), **Start due review** (puzzles)                                                                               |
| First scan order | Review screen: board → mistake detail → move list. Home: last-game accuracy → due review → weakest theme. Puzzle: prompt → board → feedback |
| Target viewports | 390×844 (primary), 768×1024, 1440×900; must hold at 320px                                                                                   |
| Navigation       | Mobile: pill bottom bar with circular icon tabs (4). Desktop: serif wordmark + pill tabs in top bar                                         |
| Tone of voice    | Calm coach: short, specific, no hype. "Missed capture", "Best was 5. d4", "8 puzzles due"                                                   |

---

## 3. Brand

- **Name:** Chess Shinpo — always set in Fraunces semibold, tight leading; not all-caps in the wordmark.
- **Mark:** stacked-piece SVG — three stacked rhombi (progress stack) inside a rounded square or circle. Works at 24px in one color; coral/accent fill for the active/positive variant. No external image assets required.
- **Do not:** use 3D chess renders, stock photos, mascot characters, or purple/blue gradients in v1. Board positions are the only chess imagery.

---

## 4. Color

Light ("Clubhouse") is default. Dark ("Night Club") uses the same token names.

### Core tokens

| Token                                           | Light                             | Dark                              | Use                                            |
| ----------------------------------------------- | --------------------------------- | --------------------------------- | ---------------------------------------------- |
| `--bg`                                          | `#F7F4EE`                         | `#10201A`                         | App canvas                                     |
| `--surface`                                     | `#FDFBF7`                         | `#172B22`                         | Cards, panels, sheets                          |
| `--surface-2`                                   | `#E9EFEA`                         | `#20382C`                         | Sage-mist rows, tab rails, inputs              |
| `--surface-3`                                   | `#DCE8DF`                         | `#274737`                         | Selected-soft, subtle highlight                |
| `--ink` / `--ink-2`                             | `#1E3329` / `#284235`             | `#0B1611` / `#13261D`             | Deep feature/stat cards                        |
| `--border` / `--border-strong`                  | `#DCD6C9` / `#B9B1A2`             | `#304A3D` / `#466457`             | Rules, inputs, outlines                        |
| `--text` / `--text-2` / `--text-3`              | `#1C2B23` / `#4E5D54` / `#5C6A61` | `#F2EFE7` / `#C3CFC6` / `#94A69B` | Primary / secondary / muted (AA on bg/surface) |
| `--on-ink` / `--on-ink-2`                       | `#F7F4EE` / `#C6D2C9`             | `#F2EFE7` / `#B9C9BE`             | Text on ink cards                              |
| `--green` / `--green-hover` / `--green-pressed` | `#2F5D49` / `#264C3B` / `#1E3E30` | `#7CC2A4` / `#93D2B7` / `#69B393` | Primary action, best move, links               |
| `--green-soft`                                  | `#DCE8DF`                         | `#1F3A2E`                         | Soft positive background                       |
| `--coral` / `--coral-hover` / `--on-coral`      | `#F19B85` / `#E9876F` / `#1F3329` | `#F19B85` / `#F7AF9C` / `#1F3329` | Brand/active accent, selected tabs, review CTA |
| `--focus`                                       | `#2F5D49`                         | `#9BD6BE`                         | Focus ring                                     |
| `--overlay`                                     | `rgba(20,33,27,.45)`              | `rgba(0,0,0,.6)`                  | Dialog/sheet scrim                             |

### Semantic (move classification)

| Severity   | Light text / tint / border        | Dark text / tint / border         | Mark        |
| ---------- | --------------------------------- | --------------------------------- | ----------- |
| Brilliant  | `#0B6477` / `#D9F0F2` / `#8FCBD3` | `#5FD0E0` / `#13363D` / `#2C6B78` | `!!`        |
| Great      | `#1D5D8F` / `#DCEBF5` / `#9CC2DC` | `#7DB8E8` / `#172F42` / `#355D7D` | `!`         |
| Tricky     | `#69458C` / `#ECE0F5` / `#C5A9DC` | `#C3A3E8` / `#2C2039` / `#5D4777` | `!?`        |
| Best       | `#2F5D49` / `#DCE8DF` / `#9BC7AE` | `#7CC2A4` / `#1F3A2E` / `#3A705D` | `★` / arrow |
| Excellent  | `#2E7D32` / `#DCF0DD` / `#9CCB9E` | `#74D083` / `#16351D` / `#347440` | `+`         |
| Good       | `#5F6F3A` / `#EBF0DC` / `#C3CF9C` | `#B9CC7A` / `#2A3318` / `#5A6A32` | `✓`         |
| Book       | `#7A5230` / `#F0E5D8` / `#D3B99D` | `#D8B48C` / `#3A2B1D` / `#70573C` | `B`         |
| Inaccuracy | `#7F5200` / `#F6E7C5` / `#E5C67F` | `#E3B45C` / `#3A2F18` / `#6B5524` | `?`         |
| Mistake    | `#A63F18` / `#FBE2D6` / `#EFB69F` | `#F09A6B` / `#3D2419` / `#70412C` | `?!`        |
| Miss       | `#8A355F` / `#F3E0EA` / `#D5A3BD` | `#E58BB8` / `#3A1F2D` / `#75455F` | `×`         |
| Blunder    | `#A32626` / `#F8D9D6` / `#E6A09B` | `#F18984` / `#3D1D1D` / `#733534` | `??`        |

**Rules**

- Severity is **never color alone**: always label + symbol (`!!`, `!`, `!?`, `★`, `+`, `✓`, `B`, `?`, `?!`, `×`, `??`) plus tint/border.
- **Coral is the brand/active accent** (selected tab, active nav circle, primary review CTA). It is not a severity token; semantic orange/red are separate values.
- Keep the 60/30/10 balance: cream canvas, green/ink surfaces, coral only on active/primary-review moments.
- Contrast is checked in the preview; do not introduce ad-hoc hex values outside tokens.

### Board & annotations

| Token               | Light                   | Dark                    |
| ------------------- | ----------------------- | ----------------------- |
| `--board-light`     | `#EEDFC5`               | `#E7D6BA`               |
| `--board-dark`      | `#B0855B`               | `#9C7550`               |
| `--board-highlight` | `#F4D774`               | `#F4D774`               |
| `--board-last-move` | `rgba(244,215,116,.55)` | `rgba(244,215,116,.45)` |
| `--board-dot`       | `rgba(28,43,35,.22)`    | `rgba(242,239,231,.25)` |
| `--arrow-best`      | `#2F5D49`               | `#3E9B74`               |
| `--arrow-mistake`   | `#A32626`               | `#C94A43`               |

Board frame uses `--radius-md` (16px) inside a `--surface` card with 8px padding. Coordinates
use 11px Manrope 600, low-contrast on each square. Highlight = last move / selected square;
best-move arrow is green, played mistake arrow is blunder red with 0.85 opacity.

---

## 5. Typography

Self-hosted, latin-subsetted; preload Manrope only; `font-display: swap`.

| Role                             | Family                       | Spec                                                                                                                                                                                                                                     |
| -------------------------------- | ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Display serif (`--font-display`) | **Fraunces** (variable)      | Screen titles, lesson/theme titles, greeting, wordmark. 28–44px (clamp), weight 600, leading 1.08, tracking -0.01em. Uppercase greeting treatment allowed ("WELCOME, ALEX") as an inspo2 nod — used sparingly on Home/empty states only. |
| UI sans (`--font-ui`)            | **Manrope**                  | Body 15/22 mobile, 16/24 desktop; small 13/18; labels 13/18 weight 600; buttons 14–15 weight 600–700.                                                                                                                                    |
| Score (`--font-score`)           | **Barlow Condensed** 600/700 | KPI numerals 44–64px, overline labels 12px uppercase tracking 0.08em, severity stamps ("BLUNDER"), progress numbers. Always `tabular-nums`.                                                                                              |
| Data mono (`--font-mono`)        | **IBM Plex Mono**            | Move list 14/19, evals 13/18, clocks, ratings; `tabular-nums`.                                                                                                                                                                           |

Scale: 12, 13, 15, 16, 18, 22, 28, 36, 44, 52px. Avoid more than two display sizes per screen.
Long usernames/opening names wrap; never clip or ellipsize essential context.

---

## 6. Shape, spacing, elevation, motion

- **Spacing:** 4px base — 4, 8, 12, 16, 20, 24, 32, 40, 48, 64. Screen gutter: 16 mobile / 24 tablet / 32 desktop.
- **Radius:** `10` small controls/badges, `16` inputs/board frame/inner tiles, `24` cards, `28` sheets/dialogs, `full` pills, chips, icon buttons, nav tabs.
- **Elevation:** flat `--surface` cards with 1px `--border`; soft warm shadow only for sheets, popovers, and sticky bars. Ink cards get a subtle shadow. No card-in-card nesting.
- **Buttons:** pill radius (`full`), min-height 44px. Primary = `--green` fill with `--surface`/on-ink text (in dark, `--green` fill with `#10201A` text for contrast). Secondary = 1px `--green` outline on transparent. Accent = `--coral` fill with `--on-coral`. Ghost = text only. Danger = `--blunder` text/border.
- **Icon buttons:** 44px circle, 1.5px outline or `--surface-2` fill; active nav circle = coral fill, white/`--on-coral` icon.
- **Pills / segmented:** outlined pill row; active = coral fill (filters, tabs) with dark green text; inactive = transparent with `--border-strong` outline and `--text-2`.
- **Chips/badges:** severity badge = tint background, semantic text, 1px semantic border, uppercase Barlow Condensed label with mark. Metadata chips = `--surface-2` with `--text-2`.
- **Motion:** 120/180/240/320ms with `cubic-bezier(.2,0,0,1)`. Board piece snap (fast), eval bar fill (base), page/tab crossfade (fast), bottom-sheet slide (base), active pill morph (fast). Loading mark gently pulses; pager dots animate. All animations disabled/shortened under `prefers-reduced-motion`.

---

## 7. Layout & breakpoints

`xs <480`, `sm 480–767`, `md 768–1023`, `lg 1024–1279`, `xl ≥1280`.

- Top bar 56px; mobile bottom nav 64px + safe-area inset; content max 1280px; board max 560px; side panel 360px.
- **Mobile (<768):** single column; board full width (max 560); bottom nav; review panels become segmented tabs below the board; mistake details open in a bottom sheet.
- **Tablet (768–1023):** board + side panel split where width allows (board ≤ 60vw); bottom nav may become a top tab strip.
- **Desktop (≥1024):** Game Review = board column + right panel; Home = 2-column bento grid (main column 1.4fr, side 1fr).
- Stable dimensions for board (aspect-ratio 1/1), player strips, eval bar, nav and toolbars; no shift when labels appear.

---

## 8. Components

### Primitives

- **Button** — variants primary / secondary / accent / ghost / danger; sizes md (44) / sm (36); states default, hover, active, focus-visible, disabled, loading (spinner + label).
- **IconButton** — 44 circle or 36 compact; outlined or soft; always `aria-label`.
- **Segmented tabs / Pill filters** — single-select; used for Review/Moves/Mistakes, difficulty/time/color filters, lesson filters.
- **Chip / Tag** — metadata or theme tag; optional leading icon.
- **SeverityBadge** — all eleven move classifications with their symbol (`!!`, `!`, `!?`, `★`, `+`, `✓`, `B`, `?`, `?!`, `×`, `??`); tint + border + uppercase label; never color-only.
- **Input / Select** — `--surface-2` background, 1px border, radius 16, 44px height, focus ring; helper/error text below.
- **Toggle** — 44px hit area; green on-state; label adjacent.
- **Dialog / BottomSheet** — radius 28 top corners on mobile, scrim `--overlay`, focus trap, Escape/close button, drag handle.
- **Toast / InlineBanner** — single-line feedback, optional action, dismiss; error variant uses blunder tokens.
- **ProgressBar** — 6px pill track `--surface-2`, fill green or coral for primary review.
- **Skeleton** — `--surface-2` shimmer blocks matching final layout; no spinners for lists/cards.
- **EmptyState / ErrorState** — serif title, one sentence, primary action, optional illustration = simple board/stacked mark.

### Chess & analysis

- **ChessBoard** — CSS grid 8×8, interactive or read-only; square labels; keyboard square navigation; highlights for last move/selected; best-mistake arrows (SVG overlay); legal-move dots.
- **PlayerStrip** — avatar initial circle, name, rating, captured material mini glyphs; "You" variant gets a small coral dot.
- **EvalBar** — vertical on desktop, thin horizontal on mobile; white/ink split with smooth fill (`--dur-base`), numeric eval label in mono.
- **MoveControls** — circular icon buttons: first, previous, play/pause, next, last; 44px; keyboard shortcuts.
- **MoveList** — two-column scoresheet in mono (`tabular-nums`), active move highlighted with `--surface-3`, classification mark colored by token; clickable rows; auto-scroll.
- **EvalChart** — sparkline/area chart in green/ink with coral/red dots at mistakes; current ply marker; hover/tap scrub; table/summary fallback for screen readers.
- **MistakeCard** — severity badge, move ("5. Bxf7+??"), "Best was 5. d4", one-sentence explanation, theme chips, actions "Show on board" / "Practice this position". Blunder card uses blunder-tint left accent or top border, not full red fill.
- **LineViewer** — SAN move tokens in mono; clickable to jump to position; "best line" arrow.
- **GameCard / GameRow** — compact row: result badge (W/L/D), opponent, opening, accuracy in score font, date, status chip (`new`, `analyzing 42%`, `analyzed`).
- **SyncStatus** — pill in top bar: online/offline, last synced, sync button with progress.
- **AnalysisProgress** — inline bar + "Analyzing move 12 of 38" + Cancel; resumable after reload.
- **ThemeCard / LessonCard** — title, your mistake count, weighted loss, mastery bar, last seen; CTA "Drill this theme".
- **PuzzlePrompt / PuzzleBoard / PuzzleFeedback** — prompt serif; board; after-answer state with best-move arrow, explanation, "Next"; progress "3 of 8".
- **TrendChart / MasteryBar / StatCard** — ink stat card with big score-font number + delta; editorial chart lines, no rainbow palette.

### Logo mark

Inline SVG: three stacked diamonds/rhombi forming a small tower (progress stack), 24px and 32px sizes. Used in top bar, loading state, and app icon (with cream/green tile). Wordmark "Chess Shinpo" in Fraunces 600 next to mark.

---

## 9. Screen specifications

### Home / Today

- Top bar: mark + wordmark (mobile: compact mark), sync status pill, avatar/initial circle.
- Greeting block: overline "MASTER CHESS" (score font), display serif "Welcome, Alex" (or uppercase split lines), optional small streak copy.
- **Ink hero card** (deep green-black): label "LAST GAME", result pill, accuracy in Barlow Condensed 56–64px, delta, mini sparkline, opponent/opening, mistake summary, "Review game →" pill (coral or cream outline).
- **Coral card:** "Today's review" — due puzzle count (condensed), "from your last 3 games", primary button "Start review →".
- Bento row: "Weakest theme" (e.g., Missed captures + mastery bar) and "Puzzles due / Streak" cards.
- Recent games list (inspo1 rows, rounded card): result badge, opponent, opening, accuracy, chevron.
- Empty state: if no username → onboarding card "Enter your chess.com username"; if no games → "Sync games"; if no analysis → "Analyze last game".
- Loading: skeleton hero card + list rows; sync pill shows progress. Error: inline banner with Retry; cached content stays usable.

### Game Review

- Header: back circle, game title ("You vs. Daniel K."), meta chips (opening, time class, result), status pill ("Analyzed · depth 12").
- Desktop grid: board column (eval bar + board + player strips + controls + "Move 5 · Bxf7+??") and right panel (pill tabs: Review / Moves / Mistakes).
- Review tab: three stats (Accuracy, Mistakes, Blunders) in score font; EvalChart; mistake cards; clicking a card jumps the board and highlights arrows.
- Moves tab: MoveList with classification marks.
- Mobile: board full width; eval bar slim above board; tabs below board; mistake detail bottom sheet.
- States: not analyzed → CTA "Analyze game" with depth selector; analyzing → progress + cancel, partial chart appears; engine failure → error with Retry; no mistakes → success state "Clean game — 0 mistakes" with next action; offline → works from cache.

### Puzzles / Review

- Top bar: back circle, title "Review · Missed captures", info circle.
- Progress: "3 of 8" + segmented dots/bar.
- Prompt: serif "White to play" + sans "Find the best move".
- Board: interactive, no eval bar/arrows before answering; touch drag/click.
- After answer: correct → green state, best move arrow, short explanation, Next; wrong → show played move, best move arrow (green), refutation, explanation, "Try again later"; schedule updates.
- States: empty queue → "You're caught up" with "Review a game" CTA; loading → skeleton board; error → retry.

### Lessons

- List: title, count of mistakes, weighted loss, mastery bar, last drilled; ordered by weighted loss.
- Detail: inspo2 book-detail layout — deep green hero card with theme name in serif + stats (your mistakes, average loss); "Concept" section (2–3 sentences); "Your examples" — 2–4 mini boards with source game/move; primary CTA "Drill this theme" (coral pill/outline cream).
- Empty: no lessons until at least one game analyzed.

### Progress

- Stats strip: Accuracy (avg last 10), Blunder rate, Puzzles solved, Streak — score font.
- TrendChart accuracy over games; Blunder rate by phase (opening/middlegame/endgame) bars; Theme masteries; recent activity list.
- Loading skeletons; empty state "Analyze your first game to see trends".

### Onboarding / Settings

- Onboarding bottom sheet: username input → "Sync games" primary → progress (months fetched, games imported) with Cancel → success "64 games imported" + "Analyze latest game".
- Settings: username, analysis depth (Quick 12 / Deep 18), classification thresholds, theme (System / Light / Dark), backup export/import, clear local data (danger confirm).

---

## 10. Content states matrix

| State      | Trigger                                                           | Visible feedback                                              | Safe next action                                 |
| ---------- | ----------------------------------------------------------------- | ------------------------------------------------------------- | ------------------------------------------------ |
| Loading    | Sync, analysis, engine load, data fetch                           | Skeletons / progress bar with ply count / loading mark + dots | Cancel where supported                           |
| Empty      | No username, no games, no mistakes, no due puzzles                | Friendly serif title + explanation + primary action           | Enter username / Sync / Analyze / Browse lessons |
| Error      | API/offline/engine failure                                        | Specific message, retry button, cached content preserved      | Retry; continue offline                          |
| Partial    | Analysis in progress, partial import                              | Available results shown; remaining clearly marked             | Cancel or let finish                             |
| Success    | Sync/analysis complete, puzzle solved                             | Confirmation line/toast + next action                         | Review game / Next puzzle                        |
| Permission | No login needed (public API). Optional persistent storage request | Explanation before browser prompt                             | Allow / Not now                                  |

---

## 11. Accessibility & responsive rules

- WCAG 2.2 AA: 4.5:1 body text, 3:1 large text/UI components; no information by color alone.
- Focus-visible: 2px `--focus` ring, 2px offset, on every interactive element; logical DOM order; skip link on desktop.
- Touch targets ≥ 44×44px; board squares sized to viewport (min ~40px on 320px width; use full available width).
- Keyboard: arrow keys navigate board squares when focused; Enter/Space activate; ←/→ step moves when move list is focused; Escape closes sheets/dialogs; focus returns to trigger.
- Screen readers: board has `role="grid"` with labeled squares; move changes, analysis progress and puzzle feedback via `aria-live="polite"`; charts have text summary/table alternative.
- Motion: honor `prefers-reduced-motion`; no autoplay video/animations; no flashing.
- Zoom: 200% text resize does not clip labels; long names wrap; test 320px width.
- PWA: safe-area insets on bottom nav; tap highlight removed; inputs use ≥16px font to avoid iOS zoom.

---

## 12. Implementation notes

- **Styling:** CSS custom properties (`tokens.css`) + CSS Modules; no generic UI kit. Icons: inline SVG set (Lucide-style 1.5px stroke) or `lucide-react`.
- **Fonts:** self-host variable woff2 subsets (`@fontsource-variable/fraunces`, `@fontsource-variable/manrope`, `@fontsource/barlow-condensed`, `@fontsource/ibm-plex-mono`); preload Manrope only.
- **Themes:** `data-theme="light" | "dark"` on `<html>`; default light; "System" resolves via `prefers-color-scheme`. Persist preference locally.
- **Board rendering:** board colors/arrows come from tokens; use inline SVG overlay for arrows; pieces are vector/SVG or Unicode glyphs from the board library — no raster 3D assets in v1.
- **Charts:** hand-rolled SVG components (no chart library needed for sparkline/eval/trend) using token colors.
- **PWA:** manifest theme color `#F7F4EE` light, `#10201A` dark; icons use cream tile + green stacked mark (maskable safe zone).
- **Token discipline:** no raw hex in components; if a value is missing, add a token to `design-tokens.json` and `tokens.css` first.

---

## 13. Acceptance checklist for UI work

- [ ] Uses only tokens from `tokens.css` (no ad-hoc colors/spacing/radii)
- [ ] Light and dark themes both pass contrast checks
- [ ] Severity shown with label + symbol + tint, not color alone
- [ ] All interactive elements have hover, active, focus-visible, disabled, loading states
- [ ] Loading, empty, error, partial, success, permission states implemented per matrix
- [ ] Renders cleanly at 320, 390, 768, 1440 widths; board keeps 1:1 aspect
- [ ] Keyboard navigation + screen-reader labels verified
- [ ] `prefers-reduced-motion` respected
- [ ] No decorative 3D chess renders in v1
