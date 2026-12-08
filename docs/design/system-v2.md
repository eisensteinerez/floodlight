# Design system v2 (the kit)

The shared pieces every research screen is built from. Live, in every theme, at `#/styleguide` (owners and admins).

| Layer | File | Prefix |
|---|---|---|
| Tokens | `tokens.css` (end of file, one block for all six themes plus a dark and a light block) | `--k-*` |
| Styles | `themes.css` (end of file) | `.kit-*` |
| Renderers | `kit.js` → `window.flKit` | |
| Documentation page | `styleguide.js` (+ `.sg-*` in `pages.css`) | |
| Tests | `tests/design/d1_kit.test.js` | |

## Direction

- **Product.** A research desk for people checking a player line or a match before it starts.
- **Character.** Exact, nocturnal, quick to read.
- **World.** A stadium at night: graphite stands, one hard light.
- **Moments.** The game-log-vs-line chart and the line card. Colour is spent there and in hit-rate chips; chrome stays quiet.
- **Signature.** *The line*: one thin rule in the theme's accent (`--k-line`, 2 px) that marks a prop's line wherever it
  is drawn (chart, stat-bar mark, slider). Nothing else uses it.

## Tokens

- **Type.** Interface family = the theme's body face (`--k-font`). Scale: 11, 12, 13, 14, 16, 18, 22, 28, 36, 44 (`--k-fs-2xs` … `--k-fs-fig`).
  Weights 500 / 650 / 750. Every stat uses `font-feature-settings: var(--k-num)` (tabular, lining figures).
  The display face (`--k-font-display`) is for the landing page and the hero score only.
- **Space.** 4 px grid: `--k-1` 4 … `--k-8` 48.
- **Corners.** `--k-r-xs` 6, `sm` 8 (chips inside, grades), `md` 12 (tiles, controls), `lg` 16 (cards), `xl` 20 (panels), `pill`.
  Inner corner = outer corner − padding.
- **Depth.** `--k-e1` hairline (cards), `--k-e2` raised (menus, tooltips), `--k-e3` the theme's pop shadow. On dark themes depth is a surface step.
- **Surfaces and ink.** `--k-bg`, `--k-surface`, `--k-raised`, `--k-sunken`; `--k-ink`, `--k-ink-2`, `--k-ink-3`; hairlines `--k-hair`, `--k-hair-2`.
- **Hit and miss.** Dark: mark `#24AA8E` / `#E5604B`, text `#4FD1AE` / `#FF8A75`. Light: mark `#00805F` / `#C23A1F`, text `#00704F` / `#B0321A`.
  Validated with the dataviz palette validator (lightness band, chroma, colour-blind separation ≥ 8, contrast ≥ 3:1 for marks);
  text versions pass 4.5:1 on every theme's surface (test). Over/under in charts use the same pair (`--k-over`, `--k-under`), push is `--k-push`.
  Hit and miss are never shown by colour alone: a number or a word is always beside them.
- **Motion.** One curve `--k-ease`, durations 120 / 200 / 320 ms. Colour and opacity only. Reduced motion stops the skeleton sweep and transitions.

## Components

| Component | Markup / call | Use for | States |
|---|---|---|---|
| Card | `.kit-card` (+ `.is-raised`, `.is-sunken`, `.is-flush`), header `.kit-card-h` | Every content block | — |
| Chip | `button.kit-chip[aria-pressed]` in `.kit-chips` (+ `.is-scroll` on phones), count `.kit-chip-n` | Filters, choices | default, hover, pressed (ink fill), focus ring, disabled; 36 px tall, 44 px to touch |
| Hit-rate chip | `flKit.hr(window)` | Board cells | tone by rate: ≥70%, ≥55%, even, ≤45%, ≤30%, none |
| Hit-rate strip | `flKit.strip(flKit.windows(games, { line, side, opp, oppAbbr }))` | L5, L10, L20, vs opponent, season | five across at every width |
| Stat bar | `flKit.bar({ label, value, max, mark, tone, text, sub, aria })` | Chance vs market, minutes, usage | the `mark` is drawn as the line |
| Game-log chart | `flKit.chart({ games, line, side, stat, n, w })` | A player's games vs the line | hover and arrow keys read a game; a table view; `title` summary |
| Line lab | `flKit.lineLab(el, { games, line, side, stat, opp, oppAbbr })` | Strip + chart + slider | slider and ± steps; "Back to the posted line" |
| Table | `.kit-tw > table.kit-table`, numbers `td.n`, sort `th[aria-sort] > button` | Boards, logs | hover row, sticky head |
| Tag, grade, figure | `.kit-tag`, `.kit-grade.g-A…D`, `.kit-fig` | Labels, evidence grade, big numbers | |
| Skeleton | `flKit.skel('line' \| 'fig' \| 'chip' \| 'bar', n, widths)` | Waiting for data | sweep stops under reduced motion |
| State | `flKit.state({ kind: 'empty' \| 'slow' \| 'error', title, body, action \| actions, inline, center })` | Empty, slow and failed | one each |

Hit rates in the kit are always `flLabCore.splits` (the Lab's own count: pushes leave the rate, n counts games). Nothing is recomputed.

## Rules for empty, loading and failed

1. A skeleton shows for 12 seconds at most, then the slow state with Try again (`states.js` keeps the clock).
2. Plain "Loading…" text only in a small `role="status"` line, never a heading.
3. A state takes the place of what it describes. No banner above data that did load; if part of a list failed, say so in one line at the end of the list.
4. One notice per view. The header's "Some data delayed" stands for every failed feed; a page adds one inline line where the missing data would be.
5. Empty says what would be here and the one thing to do next.

## Do and don't

| Do | Don't |
|---|---|
| Put colour in the data: hit-rate chips, bars, the line | Colour the chrome (headers, buttons, borders) |
| Use the ink fill for a pressed chip | Use the accent for selection; it belongs to the line |
| Label the latest and the best bar | Put a number on every bar |
| Right-align numbers in tabular figures | Mix `24.5` and `24.50` on one screen |
| Use one state component per view | Stack a "delayed" banner above a list that loaded |
