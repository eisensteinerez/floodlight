# The Lab: information architecture (Lab Core)

Owner: Lab Core thread. Read this before adding a Lab page. Other Lab threads (Trends, Tools) plug their pages in
through the sub-page registry described in section 5, so nobody has to edit `labpage.js` to add a page.

## 1. What the Lab is for

One job: **help a person decide whether a player line is worth a closer look, before the game starts.** Everything in
the Lab answers one of four questions, and each Lab page owns one:

| Question | Page | Address | Owner |
|---|---|---|---|
| What is open tonight, and which lines stand out? | Prop Board | `#/lab/explorer` | Lab Core |
| Which players keep doing the same thing? | Trend Finder, Streaks | `#/lab/trends`, `#/lab/streaks` | Lab Trends |
| Which opponents are soft on a stat? | Matchups | `#/lab/matchups` | Lab Trends |
| How do these players or lines compare, and what am I tracking? | Compare, Watchlist, Slip Builder | `#/lab/compare`, `#/lab/watchlist`, `#/lab/slip` | Lab Tools |

A single player and prop always ends at the **player prop page** (the Lab workspace, `flLab.open({ sport, name, stat,
line, side })`, Design's player page).

## 2. What the Lab does today (mapped 8 Dec 2026, v1.29)

| Piece | File | What it does |
|---|---|---|
| `#/lab` hero | `labpage.js` `render()` | "Ask the Lab" search (ESPN players, teams, leagues, and today's props), "Try" chips |
| Tool tabs | `labpage.js` `TOOLS` | Prop explorer, Compare, Matchup, Trends; open in the workspace below |
| Workspace | `lab.html` in an iframe, `labtools.js`, `research.js` | Player and team pages, Compare and Trends tools, classic research for tennis, college and minor leagues |
| Start with tonight's hottest | `labpage.js` `drawStart()` | Six "hot" players (market.js `hotRead`: cleared 7 of 10 and 3 of 5, 8+ games) |
| Saved boards | `labpage.js` boards, `#/boards`, `#/board/<id>` | Save any view; flags when a saved line moves, closes or gets an injury note; shareable read-only link |
| Prop Explorer | `propx.js` at `#/lab/explorer` | Every open verified line with filters, sorts and a research panel |
| Numbers | `labcore.js` | `splits()` (L5/L10/L20/season/home/away/vs opponent), evidence grade, supported edge breakdown |
| Feed | `markets.js` (`flMarkets`), `edge.js` (`flEdge`) | The verified open markets from `/api/lab/board?sport=` (PrizePicks, Sleeper, Underdog lines + game logs) |

### What every open prop carries (the only data the Lab may use)

From `/api/lab/board` through `edge.js propPick()` and `markets.js enrich()`:

- **Who and when:** player, team, opponent, start time, event id, headshot URL, sport.
- **The line:** stat key and label, line, the side our meter prefers, every provider's line (`offers`), a two-sided price
  where one provider posts it (`pOver`, turned into a market chance), the line it opened at (`lineFrom`, `openLine`).
- **The record:** up to 60 recent games per player, newest first: value, home or away, minutes, opponent name and
  abbreviation, date.
- **Our reading:** chance for the side (`ours`, calibrated where a map beat the raw chance), meter confidence
  (High / Medium / Low), market chance and edge in points, supported edge, evidence grade, injury and availability.

Per sport today: NBA and WNBA (points, rebounds, assists, 3-pointers, blocks, steals, combos), NFL (passing, rushing,
receiving yards, receptions, touchdowns), NHL (shots on goal, points, blocked shots, saves), MLB (strikeouts, hits,
total bases, runs, RBIs), soccer (shots, shots on target). The exact list is whatever the providers post that day.

**Not in the data:** player positions, sportsbook American odds, play-by-play. So the Lab never shows a
"vs position" number or odds it does not have (see section 4).

## 3. The Lab home (`#/lab`)

Read top to bottom in five seconds:

```
The Lab                                         [Ask the Lab: a player, a team or a prop …  ⌘K]
[All 46] [NBA 36] [NHL 6] [NFL 4]                ← sport pills, with the sport's icon and tonight's count

┌ Prop Board ─────────┐ ┌ Trend Finder ───────┐ ┌ Matchups ───────────┐
│ Every line tonight  │ │ Players on a run    │ │ Soft defenses       │
│ 46 props tonight    │ │ 12 hot trends       │ │ 7 games tonight     │
└─────────────────────┘ └─────────────────────┘ └─────────────────────┘
┌ Compare ────────────┐ ┌ Watchlist ──────────┐ ┌ Slip Builder ───────┐
└─────────────────────┘ └─────────────────────┘ └─────────────────────┘

Tonight's hottest          the 6 best hit rates (last 10, 8+ games), each a card:
[photo] Name · TEAM v OPP · Over 26.5 points · 90% (9 of 10) · last 10 as bars vs the line · Lean Over 62% · High

Saved boards · More tools (tennis, combos, college) · one line: hit rates describe the past.
```

- Each tile is a link to its page, with one line saying what it is for and one live count from the feed.
  A tile whose page is not built yet links to today's closest tool (Matchups → Matchup tool, Watchlist → Saved boards,
  Slip Builder → Parlays) until its thread registers the page.
- The sport pills filter the counts and the hottest cards, and are remembered (`fl.labSport`).

## 4. The Prop Board (`#/lab/explorer`)

A dense, sortable table of every open verified line, one row per line, fast enough to scan 500 rows.

| Column | Meaning | Source |
|---|---|---|
| Player | headshot (monogram fallback), name, team v opponent, start time | feed |
| Prop | "Over 26.5 points"; the side is our lean | feed + meter |
| L5, L10, L20, Season, H2H | hit rate of that side in that window, chip coloured by rate, with "8/10" under it | `labcore.splits` |
| Avg vs line | last-10 average and its distance from the line | game log |
| L10 | the last 10 games as bars against the line | game log |
| Streak | games in a row on the lean side, newest first (a push ends it) | game log |
| Opp rank | how much tonight's opponent allows in this stat, see below | game logs on the board |
| Lean | our side, chance and meter confidence | `ours`, `conf` |
| Best line | the most favourable line any provider posts for the lean side, with the provider | `offers` |

**Opp rank (stat allowed, not by position).** For each sport and stat, every game in the logs of every player on
tonight's board is compared with that player's own average; the ratios are averaged per opponent. Rank 1 allows the
most. An opponent needs 5 or more games to be ranked; the tooltip says how many teams were ranked and how many games
stand behind the rank. Positions are not in the stored logs, so the label never says "vs position". When the Lab
Trends thread ships a defense-vs-position table (`window.flMatchups.rank(sport, stat, opp, pos)`), the board reads it
instead.

**Filters** (sticky bar): sport, prop type, game, minimum L10 hit rate, minimum games, over or under, confidence, player
search. **Presets:** Hot overs (overs, L10 70%+, 10+ games), Fade candidates (unders, L10 70%+, 10+ games), Long streaks
(streak 5+), Soft matchups (opponent in the top third for the stat). **Sort** on every column (click the heading;
again to flip). **Saved views** keep a name and the address; **Copy link** shares the exact view. The whole state is in
the address: `#/lab/explorer?sport=nba&stat=pts&min=70&games=10&side=over&conf=High&sort=l10&dir=desc`.

**Keyboard:** `j`/`k` or ↓/↑ move the selection, Enter opens the player prop page, `/` jumps to the player search,
Esc clears the search. **Speed:** rows are virtualised (only what is on screen is drawn), filtering runs on each key
press without a server call.

**Explainability:** every number has a tooltip saying what it is and its sample ("Last 10: over in 8 of 10 games").
The selected row's **Why this lean** chips are plain facts from the same data: "Over in 8 of last 10", "Averaging 29.1
against a 26.5 line", "Opp allows the 3rd most points (of 24 ranked)", "Line moved +1.0 since it opened",
"Over in 3 of 4 against MEM". No generated text and no AI.

**States:** skeleton rows for at most 8 seconds, then the slow state with Try again; an empty filter result says which
filter emptied it and offers to clear it; a failed feed uses `flFeeds.inline`.

## 5. Adding a Lab page (for Lab Trends and Lab Tools)

`labpage.js` keeps a registry. Load your file in the `labpage` bundle (after `labpage.js`, see `GROUPS` in
`tools/build.mjs`) and register:

```js
window.flLabSub.add('trends', {
  title: 'Trend Finder',                 // the page heading and the tab title
  tile: { line: 'Players on a run, in plain words', icon: 'trend' },   // optional: changes the hub tile
  count: ctx => ({ n: 12, label: 'hot trends' }),   // optional: the live count on the hub tile; ctx.markets, ctx.sport
  render(el, qs, api) { /* draw into el; qs is the address after '?' */ },
  onLeave() { /* optional */ },
});
```

- The address `#/lab/<key>` opens it full width with a "Back to the Lab" button; the Lab's own sections step aside.
- `api.open(args)` opens the player prop page; `api.address(qs)` replaces the address's query without a history entry;
  `api.markets(sport?)` is the open verified feed.
- The hub tile for a registered key links to `#/lab/<key>` at once. Keys reserved: `explorer` (Prop Board), `trends`,
  `streaks`, `matchups`, `compare`, `watchlist`, `slip`.

Shared Lab pieces in `boardcore.js` (`window.flBoardCore`, pure, unit-tested in `tests/boardcore.test.js`):
`rows(markets)`, `rowOf(p)`, `streak()`, `oppRanks()`, `why(row)`, `spark(values, line, side)`, `hottest(rows, n)`.
Until Design's `docs/components.md` exists, they are documented here:

| Piece | Call | Notes |
|---|---|---|
| Spark (last games vs the line) | `flBoardCore.spark(values, line, side, { w, h, label })` | values oldest first; bars `.sp-h` hit, `.sp-m` miss, `.sp-p` push; the line in `--k-line`; carries its own `aria-label` |
| Board row | `flBoardCore.rowOf(market)` | `{ w: { l5, l10, l20, season, h2h }, avg10, diff, last10, streak, lean, best, move, rank }`; a window's `shown` is false under 5 decided games |
| Why this lean | `flBoardCore.why(row)` | `[{ t, tone: 'pos' | 'neg' | 'neu', tip }]` |
| Hottest cards | `flLabHub.hottest(el, markets)` | the Lab home's six cards |
| Headshot with monogram | `flLabHub.face(src, name, 'av-sm' | 'av-md')` | the `.avx` pattern from `themes.css` |

## 6. Shared Lab pieces: `window.flLabUI` (labhub.js)

Every Lab page uses these so the Lab reads as one product. labhub.js loads before labdesk.js and labtrends.js in the
`labpage` bundle.

**One Lab sport.** Stored in this browser as `fl.labSport`. Changing it anywhere fires `fl:labsport`
(`{ detail: { sport } }`); re-render on it and refocus `[data-labsport="<sport>"]`.

```js
flLabUI.sport.pick({ single, sports, counts })  // -> { sport, asked, switched, note, counts }
//   nothing stored: the sport with the most open verified lines (flMarkets.open())
//   stored sport with no lines while another has some: that one, switched: true, note "No NBA lines yet, showing NHL."
//   the stored choice is never overwritten by a switch. single: 'all' becomes the busiest sport. sports: what the page
//   supports. counts: your own { sport: n } (a research pool, say) instead of open lines.
flLabUI.sport.html({ value, all, sports, counts, label })  // a role=radiogroup of kit chips with counts; taps and arrows call set()
flLabUI.sport.set(sport)                        // store and announce
flLabUI.sport.counts()                          // { sport: open lines }
```

**One page header.**

```js
flLabUI.head({ title, sub, eyebrow = 'The Lab', id = 'labPhT', note, extra, actions = ['copy', 'glossary', 'help'] })
// header.lab-ph: eyebrow, h1.pg-title (tabindex -1), a one-line subtitle, a role=status note line, and on the right
// your own buttons (extra) then Copy link, Glossary and ?. flLabUI.note(el, text) sets or clears the note later.
```

**One content width.** `#pg-lab` sets it for every Lab page (wider than the rest of the site at 1300 px and up, for the
Prop Board's table) and keeps the scrollbar's room. Pages add no width, padding or margin of their own.

**Last-known numbers.** `flLabHub.keep(markets)` stores the open lines after each read; `flLabHub.cached()` returns the
ones whose games have not started (read in the last 12 hours) so the Lab home paints at once, marked with their time,
and refreshes when the feed answers.
