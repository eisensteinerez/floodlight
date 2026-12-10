# Floodlight components (flKit)

Every research screen is built from one shared library: `kit.js` (`window.flKit`) for the markup and behaviour,
`themes.css` (`.kit-*`) for the look, and the `--k-*` tokens in `tokens.css` for colour, type, spacing and timing.
Design owns this library. Lab, Predictions, Match, Soccer and every other thread compose from it.

**Build on it, don't fork it.** If a component is missing an option you need, ask Design (or add the option here in
a PR that touches only `kit.js`, the `.kit-*` block of `themes.css`, this file and the styleguide). Never copy a
component into a page file and change it there. Page-specific layout goes in `pages.css`; it should place kit pieces,
not restyle them.

You can see every component live on the admin-only styleguide at `#/styleguide`, in each of the six themes.

## Rules every component follows

- **Never invent data.** Each component returns `''` (or a plain "no data" line) rather than drawing something it
  cannot back. Sparklines and charts need 3+ games, a streak needs 3+ games, Model-vs-Market without a market price
  says so instead of showing a gap. Sample sizes are always printed next to a rate (`7/10`, never `70%` alone).
- **Colour is never the only signal.** Hit/miss is also an arrow, a word or a fraction; every chart has a text
  alternative (`role="img"` plus an `aria-label` sentence, or a table).
- **Numbers line up.** Every number uses tabular numerals (`font-variant-numeric: tabular-nums` via the kit styles).
- **No purple.** Over/hit is `--k-hit` (green), under/miss is `--k-miss` (red), even is neutral, Floodlight is the
  accent (amber in the default theme), the market is neutral grey.
- **44 px targets** on touch, a visible focus ring, and no motion when `prefers-reduced-motion` is set.
- **Text is 12 px or more, tabs 13 px or more** (Erez's v1.110 review). That counts chart text at the size it shows
  (charts redraw at their real width, see Fit), the browser's own `<small>`, and initials in a crest or face: a crest
  is 24 px so its letters print at 12 px, and a mark under 24 px keeps its disc without letters (its name is beside it).
- **Two heading styles.** The page title is `.pg-title` (Home's gold poster TODAY), one size on every page
  (`--title-size`). The section title is `.sec-h > h2`: the display face, italic 800, sentence case, `--t-sec`. Card
  titles, card labels and list sub-heads are smaller and are not section titles.
- **Hit rates come from `flLabCore.splits`** (through `flKit.windows`), never a copied count. Player lines come only
  through `window.flMarkets`.

`games` everywhere means newest first: `[{ v, opp, oppAbbr, date, home, min }]`, as the market feed and labcore use.

---

## Faces: `flKit.face(o)`

A headshot or a team logo in a circle, with the initials underneath. If the picture is missing or fails to load, the
monogram shows, never a broken image.

| Option | Type | Default | |
|---|---|---|---|
| `src` | url | none | Headshot or logo. Optional. |
| `name` | string | | Used for the monogram (`Sample Guard` → `SG`, one word → first two letters). |
| `kind` | `'player'` \| `'team'` | `'player'` | Team logos sit on a lighter disc with a little padding. |
| `size` | px | `40` | Minimum 16. |
| `color` | `#rrggbb` | none | The team's colour. With no picture, the initials sit on it, in dark ink when the colour is light. Purple or violet colours are ignored (no purple in Floodlight). `flHub.teamColor(sport, abbr)` reads it from today's scoreboards. |
| `label` | string | none | Give one when the face stands alone; leave it out when the name is printed next to it (it is then `aria-hidden`). |

```js
flKit.face({ src: p.headshot, name: p.name, size: 32 })
```

## Hit-rate chips and strip: `flKit.windows`, `flKit.hr`, `flKit.strip`

`windows(games, { line, side, opp, oppAbbr })` returns L5, L10, L20, vs-opponent and season windows
`{ key, label, short, hit, n, dec, push, rate }` from `flLabCore.splits`. Pushes leave the rate; `dec` is the
decided games.

- `hr(window, label?)` is one chip: `L10 70% 7/10`, tinted by `tone(rate)`.
- `strip(windows)` is the five windows side by side (the player page header).
- `tone(rate)` gives `is-hit2` (70%+), `is-hit` (55%+), `is-even`, `is-miss` (≤45%), `is-miss2` (≤30%) or `is-none`.

Screen readers hear `L10: 70%, 7 of 10, 1 on the line`.

## Bar chart against the line: `flKit.bars(o)` (and `spark`, `chart`)

The one bar chart for a player's games against a line, everywhere: Home cards, the Prop Board, Trends, the player
page and the Lab. SVG, oldest game on the left. Use it instead of drawing bars by hand.

- **Bars**: rounded tops (up to 4 px), a gap about a third of a bar, filling the chart's height. Colour says the result:
  green when the side picked hit (over or under), muted red when it missed, grey for a push (exactly on the line), each
  with a soft top-to-bottom shade.
- **Zero games** (built in, the default): a game of 0 is a short grey rounded stub (4 px) at every size, so every game
  slot shows and a chart of an Under 0.5 never looks empty. Full and card charts print a "0" over each stub; row-size
  charts (under 48 px tall: `compact`, table cells) keep no labels at all, like their other values. The result is
  still in the tooltip, the table and the label. `zeros: 'result'` colours the stub by the pick; `zeros: 'stub'` drops
  the "0"; `zeros: 'label'` prints it even on a row-size chart.
- **Key** (full size): "Hit", "Miss", "Push" (only when there is one) and "Line 0.5". The words never say over or
  under, so the key means the same thing on an Under pick. No purple, pink or rainbow: gold is only the line.
- **Line**: a solid 2 px gold line at full strength across the whole plot (2 px at any size: `non-scaling-stroke`),
  with its value in a gold pill at the right end. The pill is as wide as its number and sits wholly inside the chart,
  2 px from its right edge, so "29.5" never loses a digit.
- **Labels**: the value on top of each bar when it fits. Full size (and cards with `axis: true`) add the opponent and
  date under the bars (`@DAL 12/6`) at 12 px, never under 11 px and never rotated. When they can't all fit, every other
  bar keeps both; tighter than that the date goes and the opponent stays, on as many bars as fit without touching.
  Four faint gridlines; no border, boxes or axis numbers.
- **Fit** (built in): a chart is drawn again at the width it really shows at, once it lands and whenever its box
  changes size, so its text and line keep their real size in a narrow card (a 360-wide chart in a 200 px card used to
  draw its labels at 7 px). Row-size charts and the line lab are left alone; `fit: false` opts out.
- **Tooltip** on hover, tap and arrow keys: date, opponent, value, minutes when known, and the result against the line.
  It closes when the pointer leaves the chart or the window, on any scroll, on a tap or click outside the chart, on
  Escape and when the tab loses focus. A tap keeps it open until the next tap.
- **Motion**: bars rise from 0 over 300 ms, staggered, only when the reader allows motion. `still: true` skips it
  (for redraws such as moving the line).
- **Too few games**: under 5 it draws nothing and says so ("Only 3 games on record so far. The chart shows from 5 games.";
  on cards "3 games so far").

| Option | Default | |
|---|---|---|
| `games` | | Newest first: `{ v, date, opp, oppAbbr, home, min }`. |
| `line` | none | Without it the bars are neutral and there is no line. |
| `side` | `'over'` | `'under'` flips which bars count as hits. |
| `stat` | `'value'` | Used in the label and tooltip ("Points"). |
| `size` | `'card'` | `'full'` adds opponent and date, the table view, the key and the window switch. |
| `n` | `10` | Games shown: a number or `'season'`. |
| `switch` | `true` (full) | L5 / L10 / L20 / Season. Only windows that add games are offered. |
| `w`, `h` | card 240×72, full 640×260 (220 under 480 px) | Card charts under 48 px tall drop the pill and values (table cells). |
| `top` | none | A shared top value, for small multiples that must compare. Turns the switch off. |
| `hi` | none | The newest `hi` games stay at full strength and the rest dim, to show a streak's run. |
| `values` | `false` | Adds every game's number to the text alternative, oldest first. |
| `still` | `false` | No grow-in. |
| `fit` | `true` | `false` keeps the chart at `w` and lets it scale with its box. |
| `zeros` | grey stub, "0" from 48 px tall | `'result'` colours a 0 by the pick; `'stub'` leaves the "0" off; `'label'` adds it on row-size charts. |

`flKit.spark(o)` is `bars` at card size (90×30 by default) and `flKit.chart(o)` is `bars` at full size with the
switch, so existing callers already get the new look. Defaults: L10 on cards, L10 with the switch on full views.

**Compact: `flKit.compact(o)`** is the one size for table rows and cards: 140×40, bars coloured hit and miss for the
pick, the gold line with no pill, no labels, grey zero stubs. Same options as `bars`. Use it in place
of any hand-drawn sparkline (the 60×14 strips with a dashed floor): Prop Board rows, Trends and Streaks rows, Home
rows, the player page strip and the Lab strip.

```js
flKit.compact({ games: p.games, line: p.line, side: p.side, stat: p.label })
```

Accessibility: the SVG is `role="img"` with a sentence label ("Points, last 10 games, against a line of 24.5: over in 7
of 10."). Full charts take focus and read each game with the arrow keys; "Show as a table" lists every game.
Forced-colours mode keeps the bars and line visible.

## The line slider: `flKit.lineLab(el, o)`

`lineLab(el, { games, line, side, stat, opp, oppAbbr, n, step = 0.5 })` mounts the strip, the chart and a
"Move the line" slider (with − / + buttons) wired together: move the line and the rates and bars follow.

## Streak badge: `flKit.streak(o)` and `flKit.streakOf(o)`

`4 straight over` or `Missed 3 straight`, with an arrow. A push ends a run. Nothing below `min` (3) games, so one or
two games never make a "streak".

`streakOf({ games, line, side })` returns the raw `{ n, hit }` (or `null`) if you need the number.

## Confidence pill: `flKit.conf(o)`

Our chance and the evidence grade in one pill: `62% A`.

| Option | |
|---|---|
| `p` | Chance, 0 to 1. |
| `grade` | `'A'` to `'D'`. |
| `word` | Overrides the grade's word (Strong, Good, Thin, Weak) in the label. |

Returns `''` with neither. Read as `Floodlight chance 62%, evidence A (strong)`.

## Model vs market: `flKit.mvm(o)`

Two bars on one 0 to 100% scale, Floodlight and the market, and the gap in points. Without a market price it says
"No market price, so no gap" instead of drawing one.

```js
flKit.mvm({ ours: 0.62, market: 0.55 })            // gap +7.0 pts
flKit.mvm({ ours: 0.58, market: null })            // no gap, says why
```

## Stat bar: `flKit.bar(o)`

`{ label, value, max = 1, mark, tone, text, sub, aria }`: a filled track with an optional mark on the same scale.
Add `is-lg` to `tone` for the thick horizontal bar (12 px, rounded); `is-ours` fills it gold, `is-mkt` grey. This is
the bar for Floodlight against the market and for any two-sided comparison (Predictions edge bars, a match's goals
and form bars). Don't draw thin custom bars.

## Floodlight against the market: `flKit.versus(o)`

`{ ours, market, oursLabel = 'Floodlight', marketLabel = 'Market', none }`: two thick bars on one 0-100% scale, gold
for ours and grey for the market, each with its value. A missing price prints `none` ("No two-sided price posted")
instead of drawing a zero. Use it wherever our chance sits beside the market's.

```js
flKit.versus({ ours: p.ours, market: p.market, oursLabel: 'Floodlight chance', marketLabel: 'Market chance' })
```

## Filter bar: `flKit.filterBar(o)`

Search, sort and actions in one row that stays under the top bar on wide screens (≥ 821 px).

```js
el.innerHTML = flKit.filterBar({
  search: { id: 'pxQ', label: 'Find a player', placeholder: 'Find a player…' },
  sort: { id: 'pxSort', options: [['edge', 'Best edge'], ['hr', 'Hit rate']], value: 'edge' },
  actions: '<button type="button" class="bt ghost">Filters</button>',
  say: '3 lines'
}) + '<div id="list"></div>';
```

Put the bar and its list **in the same parent**: a sticky element sticks only inside its parent. `say` is a polite
live region for the result count. The page wires the input and select events.

## Data table: `flKit.table(el, o)`

A sortable table. Past 150 rows only the rows on screen are drawn, so 2,000 rows scroll like 20.

| Option | |
|---|---|
| `cols` | `[{ key, label, num, sort: row => value, cell: row => html, cls, abbr }]`. A column with `sort` gets a sort button in its head. `num` right-aligns and uses tabular numerals. |
| `rows` | The data. |
| `sort` | `{ key, dir: 'asc' \| 'desc' }` to start sorted. |
| `rowKey` | `row => id`; used by `onRow`. |
| `onRow(row, ev)` | Row click. |
| `onSort({ key, dir })` | Called when the user sorts (save it if you want it remembered). |
| `caption` | Screen-reader caption. Always give one. |
| `empty` | Html shown when there are no rows. Defaults to the empty state. |
| `rowH`, `virtualAfter` | `52`, `150`. |

Returns `{ set(rows), sortBy(key, dir), rows(), destroy() }`. Call `destroy()` when the view goes away (it removes the
scroll listener).

Head buttons carry `aria-sort`; the first cell of each row is a row header. Rows have dividers, and on narrow
screens the table scrolls sideways inside its card. For a game log, mark values against the line with the cell
classes `is-hit-v` and `is-miss-v` (colour plus weight; say the line in the caption or the heading above).

```js
const t = flKit.table(el, { caption: 'Game log', rows: games, sort: { key: 'date', dir: 'desc' }, cols: [
  { key: 'date', label: 'Date', sort: g => g.date, cell: g => day(g.date) },
  { key: 'opp', label: 'Opp', cell: g => esc(g.oppAbbr) },
  { key: 'v', label: 'PTS', num: true, sort: g => g.v, cls: '', cell: g => `<span class="${g.v > line ? 'is-hit-v' : g.v < line ? 'is-miss-v' : ''}">${g.v}</span>` },
] });
```

## Tabs that scroll: `flKit.tabs(o)`

`{ items: [[key, label]], on, label, attr = 'data-tab', id }`. When the tabs don't fit, the bar scrolls sideways
with a fade on the side that has more, and the chosen tab is centred so the fade never sits on it (shell.js does this for every
`.kit-tabs` and the older `.tabs`). The page wires the clicks and keeps `aria-selected` up to date.

## Empty lists and sections: `flKit.empty(o)`

Every list or section with nothing to show draws `flKit.empty`, never its own box. It is never hollow: a picture, the
reason in one line and the next useful thing to do.

`empty({ icon, title, body | bodyHtml, actions, inline })`

- `title` says what is missing ("No games"), `body` says why or where to look in one line. `bodyHtml` is for text
  that is already escaped (a list of dates with `<br>`).
- `icon`: `calendar` (a day or week with nothing on it, the default), `filter` (filters hide everything), `search`
  (no results), `live` (nothing live), `star` (no followed teams), `chart` (no stats or picks), `trophy` (fight cards
  and events), `lines`, `lock`.
- `actions` is the way on: Clear filters, Show all, Clear search. Without one it offers **See today's games** (Home,
  every sport), or **Open the Lab** when Today is the page already.
- A failed load is not empty. Use `state({ kind: 'error', center: true, title, body, actions: [{ label: 'Try again',
  attrs: 'data-kit-reload' }] })`: `data-kit-reload` wakes the resting sources and loads the page again. Where the
  data sits inside a page that did load, use `flFeeds.inline(...)` instead.
- Old markup (`<div class="empty-state"><strong>…</strong>…</div>`) still gets the same card and a picture from
  themes.css, so nothing reads as a hollow box, but it has no action: move it to `flKit.empty`.
- kit.js loads first (the core bundle), so any page script can call it while drawing.

## Empty, slow and failed: `flKit.state(o)`, `flKit.skel`, `flKit.wait`

`state({ kind: 'empty' | 'slow' | 'error', icon, title, body, action, actions, inline, center })`

- **Empty** says what would be here and the one useful thing to do next. Pick an `icon` so different empties don't
  look the same: `search`, `calendar`, `chart`, `lines`, `star`, `filter`, `lock`.
- **Slow** is what a skeleton turns into after 8 seconds, with Try again.
- **Error** names the source in plain words. Raw upstream text goes to the console and Trust and data only.
- An action is `{ label, attrs }` (a button) or `{ label, href }` (a link). The first is the main one.
- `inline: true` is a one-line version for where a single list would have been.

`skel(kind, n, width)` draws skeleton blocks the size of what will arrive.

`wait(el, { kind, n, retry, title, body, slowAfter = 8000 })` shows the skeleton, switches to the slow state after
8 s, and returns `done()`; call it when the data arrives, then draw as usual.

One notice per view: the header's "Some data delayed" stands for every failed feed, and the page adds one inline
line where the missing data would be. No banner above data that did load.

## Cached first: `flKit.cacheFirst(o)` and `flKit.updated(at)`

For a section that is slow on a cold load (Home "Top plays today", the Prop Board): draw the last good answer at once,
say how old it is, and refresh behind it. The skeleton only shows when nothing is kept yet.

`cacheFirst({ key, load, render, skeleton, maxAge = 6 h, fresh = 2 min })`

- `key`: where the copy is kept (localStorage `fl.cf.<key>`). Put in it everything that changes what this reader may
  see, such as sport, day, user and plan, so a copy never shows across accounts or plans.
- `load()`: the normal fetch, returning a promise. states.js still watches it, so a failed feed is recorded once and
  the header says "Some data delayed". Nothing here retries.
- `render(data, { cached, at, tag })`: draws the section. It runs once with the kept copy (`cached: true`) and again
  with the fresh answer. Put `tag` beside the section title: "Updated 4 min ago", with a pulsing gold dot and
  "· refreshing" while the refresh is out.
- `skeleton()`: draws the skeleton when there is no kept copy.
- A copy older than `maxAge` is not shown. A copy younger than `fresh` is not fetched again.
- If the refresh fails, the kept copy stays on screen, the tag stops saying "refreshing" and keeps counting. With no
  copy, the promise rejects so the section shows its inline failed line.
- `cacheFirst.clear(prefix)` drops kept copies (call it on sign out).

```js
flKit.cacheFirst({
  key: `home.top.${sport}.${day}.${user?.id || 'anon'}.${plan}`,
  load: () => fetch(url).then(r => r.ok ? r.json() : Promise.reject(r.status)),
  skeleton: () => { el.innerHTML = flKit.skel('card', 3) },
  render: (d, m) => { el.innerHTML = draw(d); head.querySelector('.when').innerHTML = m.tag },
}).catch(() => { el.innerHTML = flFeeds.inline('Top plays') });
```

`flKit.updated(at, { cached })` gives the "Updated x min ago" line on its own. Every one on the page keeps counting.

## Count-up numbers: `flKit.countUp(root)`

Put `data-kit-count="62.5"` (plus `data-kit-dec`, `data-kit-suffix`, `data-kit-prefix`) on an element whose text is
already the final value, then call `countUp(container)`. It counts up once on first draw and never with reduced
motion. Use it for one or two headline figures, not every number.

## Calibration: `flKit.reliability(buckets, o)` and `flKit.calGap(S, buckets, o)`

The reliability diagram (said vs won per range, with a table one click away) and the calibration gap tiles, used by
Pick history and Predictions. Ranges under `min` (10) picks are drawn hollow and say "too few".

---

## Changing a component

1. Change `kit.js` and the `.kit-*` block in `themes.css` only, using `--k-*` tokens (no raw colours).
2. Show the change on the styleguide (`styleguide.js`) and check it in all six themes at 1440 and 390.
3. Update this file.
4. Run `node tools/build.mjs`, commit `dist/`, and run `tests/design/d10_kit.test.js`.

## Quick add "+": `flLabActs.plus(p, o)` (labacts.js)

A single "+" for a board row or card. It opens a small menu with two items, **Add to slip** and **Watch this line**.
Each item toggles, so it reads "On your slip: take it off" or "Watching: stop" when the line is already there.
Choosing an item shows the usual Lab toast with an Open link. No prices, no payouts.

- `p` is a prop line: `{ sport, name, team, opp, k, label, line, side, start }`, the same shape as `flLabActs.html`.
  Without `k` (a stat) it returns `''`.
- `o.size: 'sm'` draws a 28 px button. On touch screens it is always 44 px.
- Clicks are handled in the capture phase, so pressing "+" never opens or selects the row under it.
  - Menu keys: arrows move, Esc closes and returns focus to "+", Tab closes.
  - The menu follows its "+" when the page scrolls, and closes when the "+" leaves the screen, on resize, or on a page change.

```js
`<td class="pb-add">${window.flLabActs?.plus?.(row, { size: 'sm' }) || ''}</td>`
```
