# Floodlight redesign v2 (Dec 12 2026): contract, standards and file ownership

Brief: Erez, Dec 12 2026, "completely redesign the visual experience" (thread "Redesign Floodlight to funded-product
standard"). This file is the shared contract for the parallel agents. The primary agent integrates and owns this file.

## Ground rules for every agent
- Work only in your own worktree and branch. Commit source files only. **Never commit `dist/`** and never run
  `node tools/build.mjs` (the primary rebuilds after merging). The server serves the plain files when `dist/` is stale.
- Only edit files you own (table below). If you need a change in someone else's file, write it under "Requests" at the
  end of your final report instead.
- One commit per section with a clear message, ending with the two attribution lines:
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and
  `Claude-Session: https://claude.ai/code/session_017Y7hypd6mF3yT4NyWUDn4J`.
- No purple anywhere (`tests/test_no_purple.py`). No emoji icons. No new dependencies. 12 px is the minimum text size
  (`tests/test_css_font_floor.py`). Never fabricate statistics; when data is missing say so plainly.
- Preserve every working feature, API, auth flow, saved setting (localStorage keys) and backend behaviour.
- Look at what you build. Use `tests/redesign/shoot.js` (stand-in feeds + real Dec 12 game logs for Desmond Bane,
  Ja'Marr Chase, Tarik Skubal, a stand-in soccer forward, a 3-game player and a very long name). Check 390 and 1440 at
  least, plus 320 and 1024 for layout work. Read your screenshots and fix what looks unfinished before reporting.
- Loading rules from CLAUDE.md still apply: skeletons 8 s at most, then a slow state with Try again; plain "Loading…"
  only in a small `role="status"` line; failed outside feeds go through `flFeedErr`/`flFeeds.inline`.

## Design direction (all agents)
Premium, athletic, fast, data-rich, purposeful. References: TradingView, Apple Sports, FotMob, pro prop-research apps.
Avoid: gradients for decoration, glows, blobs, purple, cards inside cards, a border around everything, giant headings,
pill overload, badges for decoration, gauges and speedometers, explanatory paragraphs, gold everywhere.
Prefer: hairline separators (`--border`), surface steps (`--bg` → `--surface` → `--surface-2` → `--hover`), dense
aligned tables, tabular figures, one clear primary action (gold) per view.

## Tokens (tokens.css, theme id `stadium-gold`, label Midnight)
- Colour: `--bg #070B18`, `--bg-2 #0A1021`, `--surface #0E152B` (panels), `--surface-2 #161F38` (elevated),
  `--hover #1D2945`, `--border #242E49`, `--border-2 #33405F`, `--text #F5F7FF`, `--text-2 #929DB8`,
  `--muted #7885A3` (meta only; not for 12 px text on `--surface-2`), `--accent #F5C65B` (gold: selection, primary
  action, brand only), `--good/--fl-hit #20D9A0`, `--bad/--fl-miss #FF575F`, `--blue #639DFF` (links, focus, info).
- Chart: `--fl-hit-top #39DDAA` → `--fl-hit-bot #07966E`, `--fl-miss-top #FF666B` → `--fl-miss-bot #DC3848`,
  `--fl-push #929DB8`, `--fl-line`, `--fl-line-tag-bg/fg`, `--fl-grid`, `--fl-axis`.
- Type: `--font-body`/`--font-display` = Geist, `--font-mono` = Geist Mono (use for figures in tables, chart labels,
  thresholds). `font-feature-settings: var(--fl-num)` on every changing number. Sizes `--fl-fs-12 … --fl-fs-32`.
  Weights 400/500/600 (650 at most for the few headline numbers). Page titles 26–32 px, section titles 16–18 px.
- Space `--fl-1 … --fl-8` = 4 8 12 16 20 24 32 40. Corners `--fl-r-ctl 7px`, `--fl-r-comp 10px`, `--fl-r-panel 14px`.
- Motion `--fl-ease`, `--fl-t1 120ms`, `--fl-t2 180ms`, `--fl-t3 240ms`. Respect `prefers-reduced-motion` and
  `html[data-motion="reduce"]`.
- Focus: `box-shadow: var(--fl-focus)` on `:focus-visible`. Touch targets 44 px on phones.
- Icons: inline SVG, 1.75 px stroke, 20 px box, `currentColor`, Lucide-style geometry (one family everywhere). The
  site already has an icon set in `icons/`; reuse it where it fits.

## Shared components (rd-base.css, primary)
`.fl-btn` (+ `.fl-btn--primary` gold, `.fl-btn--ghost`, `.fl-btn--icon`), `.fl-seg` segmented control, `.fl-tabs`
underline tabs, `.fl-chip`, `.fl-panel`, `.fl-table`, `.fl-toast`, `.fl-skel`. Use these class names; style overrides
for your page go in your own sheet.

## Chart contract (flchart.js, Agent 2)
`flChart.mini(values, { line, side, w, h, label })` exists now (SVG string, real values, DNP = null, outlined).

`const c = flChart.create(el, opts)` builds the main interactive bar chart inside `el` (DOM + CSS, no canvas):
- `opts.games`: oldest first, `[{ id, date (ISO), opp, oppAbbr, home: true|false|null, res: 'W'|'L'|'', score, min,
  v: number|null (null = DNP, drawn as an outlined placeholder, never a zero, excluded from rates), extra: [{ k, l, v }]
  (supporting stats shown in the tooltip), logo: url|'' }]`
- `opts.line` (number or null), `opts.side` 'over'|'under', `opts.step` (snap increment, default 0.5),
  `opts.label` ('Rebounds'), `opts.player` ('Desmond Bane'), `opts.variant` 'main' (default) | 'secondary'.
- Callbacks: `onLine(line)` while the threshold is dragged or keyed (already snapped); `onPick(game, i)` click/Enter
  on a bar (open the game breakdown); `onHover(i|null)` for syncing another chart.
- Methods: `c.update(partialOpts)` animates in place (bars resize, colours cross-fade, line glides, 200 ms, nothing
  disappears); `c.highlight(i|null)` (external hover sync); `c.destroy()`.
- Look: desktop height ~360 px (340–400), phones 260–320, from container width. L10 bars fill 85–92 % of their slot,
  5–8 px gaps, 8–10 px top corners (scaled down on narrow bars), flat aligned bottoms, the briefed gradients, no
  outlines. Value label above every bar (outcome colour, 600 weight, Geist Mono) whenever the bar is ≥ 16 px wide;
  opponent abbreviation, a home/away mark (`vs`/`@`) and the date under each bar, thinned when crowded; logos when
  `logo` is given and there is room. Push = neutral. Threshold: dashed line across the plot, value tag on the right
  edge with a contrasting background, draggable by mouse and touch, keyboard focusable (Up/Down = step, PgUp/PgDn =
  5 steps), snaps to `step`. Hover/tap: the bar keeps full strength, the others drop slightly, a compact tooltip
  (player, opponent + logo, date, home/away, final score + W/L, value, line, difference, minutes, extras, Hit/Miss/
  Push), positioned above the bar and kept on screen. More than ~20 games: horizontal scroll with the y axis fixed,
  or a compact mode with thinner bars and labels on hover. Secondary variant: ~140 px tall, neutral blue bars with
  value labels, an average line, same x slots as the main chart so the two align.
- Accessibility: the plot is a focusable group with an aria-label summary; Left/Right move between games and show
  the tooltip; a visually hidden table mirrors the data.

## Statistical wording (statread.js, Agent 3): one source of truth
`flRead.describe({ values, line, side, model })` returns the numbers and the only words any page may use:
hit rate (count and %, with sample size), average, median, model projection, estimated probability (labelled
"Model estimate", never "chance tonight" from history), sample-size note ("Small sample" under 10 games), and data
quality. No "Loves/Hates this line", no "Coin flip", no "high confidence" next to a 50/50 lean. Historical rates are
always worded as history ("Over in 2 of the last 10"), never as a forecast.

## File ownership
| Agent | Scope | Owns (may edit) |
|---|---|---|
| Primary | tokens, shared components, integration, build | `tokens.css`, `rd-base.css`, `themes.css`, `theme.css`, `arena.css`, `base.css`, `pages.css`, `index.html`, `tools/build.mjs`, `server.py` (routes, PUBLIC_FILES), `fx.js`, `docs/redesign-v2.md`, `tests/redesign/shoot.js` |
| 2 Charts | the chart component | `flchart.js`, `flchart.css`, `tests/redesign/chart_*.js`, `tests/redesign/chart-demo.html` |
| 3 Player research | the Lab player page, statistical wording | `lab.html`, `labresearch.css`, `labskin.css`, `labsplits.js`, `statread.js`, `meter.js`, `labpage.js` (workspace header, frame sizing only), `tests/design/d23_lab_chart.test.js`, `tests/design/lc*.test.js`, `tests/redesign/lab_*.js` |
| 4 Home and navigation | Home, top nav, bottom nav, matchup strip, search, recently viewed | `home.js`, `shell.js`, `search.js`, `recent.js`, `rd-home.css`, `rd-shell.css`, `tests/design/d4_home.test.js`, `tests/design/d9_shell.test.js`, `tests/redesign/home_*.js` |
| 5 Prop Board | the research table and its filters | `propx.js`, `labboard.js`, `boardcore.js`, `rd-board.css`, `tests/redesign/board_*.js` |
| 6 Mobile | phone and tablet layouts across pages (batch 2) | `mobile.css`, `rd-mobile.css`, plus small fixes requested in others' files after merge |
| 7 Performance and data | the player lookup, caching, request handling | `lab.py` (player endpoint, not fonts), `discord_bot.py` data fetchers, `upstream.py`, `states.js`, `tests/test_lab_*.py`, `tests/perf/*` |
| 8 Landing and onboarding | signed-out landing, onboarding (batch 2) | `landing.js`, `onboard.js`, `guide.js`, `labacts.js` (tour only), `rd-landing.css` |
| 9 QA | independent review (batch 3) | `tests/redesign/qa_*.js`, report only |
