# Lab: Trend Finder, Streaks, Matchups, Splits and the splits module

Owner: the Lab Trends thread. Plugs into the Lab through the sub-page registry in `docs/lab-spec.md` section 5
(`window.flLabSub.add`). Until that registry is on main, `labtrends.js` brings a small stand-in with the same API, and
steps aside as soon as the real one exists.

## Pages

| Address | What it shows |
|---|---|
| `#/lab/trends?sport=nba&stat=pts&side=over&need=8&of=10&venue=home&vs=tonight&rest=0&after=L&min=30&mate=…&mateMode=without&line=25.5&who=G` | Trend Finder: "[players] who went [over] [their line in] [points] in [8] of their last [10] games", with filters for home or away, opponent (any, tonight's, one team), rest days, after a win or loss, minutes at least X, and with or without a teammate. Ranked by hit rate, then sample. Ten starter trends per sport (only those the pool has open lines for). Each row opens the prop page and folds open the splits module. |
| `#/lab/streaks?sport=nba&min=4&side=over&stat=pts&who=G` | Active hit streaks (overs) and miss streaks (unders) against tonight's open line, longest first, each with a streak badge ("8-game hit streak"), the last-10 hit rate and the last 12 games (the run in full colour). |
| `#/lab/matchups?sport=nba&stat=pts&tonight=0&cell=MEM\|G` | Defense vs position: a heat table of each team against each position group, rank 1 = allows the most above each player's own season average, with the difference in each cell. "Soft spots tonight" lists the softest cells with props tonight; a cell opens the props it touches. Hovering or focusing a cell shows a tooltip with the average, the difference, the rank and the n (games and players) behind it. |
| `#/lab/splits?sport=nba&player=Jayson%20Tatum&stat=pts&line=27.5&side=under&mate=Jaylen%20Brown` | Splits: one player and one stat, every split in one compact table (last 5/10/20 and season, home and away, vs tonight's opponent, by rest, with or without a teammate) next to the game-log chart of the last 20 games. The line is tonight's, or one the reader types. |

Trend Finder results each carry a plain-English line, "Over 24.5 points in 8 of the last 10 home games after a loss"
(`flTrend.sentence`), and a minimum-games filter (5, 8, 10, 15, 20). Every game chart is the kit's shared bar chart,
`flKit.bars` (`size: 'full'` on the Splits page; `hi` marks a streak's run), the streak badges `flKit.streak`, and faces
`flKit.face` (docs/components.md). No page draws its own bars. Trend Finder rows, Streaks rows and the trend-of-the-day
cards use it at card size with its axis (`axis: true`, 300 x 104, redrawn at the width it shows at): green hit and red
miss bars, the solid gold line with its value pill, the values over the bars and the opponent and date under them at
12 px (11 px is the floor). Too narrow for every label, the chart shows fewer games, never smaller text. Only the split
cards' many small rows keep the row-size chart (no text). On tablets (641 to 1100px) the chart takes its own line in the
row; on phones it is full width.

**No lines yet.** When no line is open (the morning before lines post, or after the last game started), the pool is the
most recent slate in the verified market record, each prop at its last line before the game, and the response says
`slate: "YYYY-MM-DD"`. Every page shows a note ("No lines are posted yet today. Showing the last slate, Tue, Dec 8")
and every "tonight" becomes "on Tue, Dec 8". The pages are never empty while any slate is on record.

Every address holds the whole state, so Copy link and Back reproduce the screen exactly.

**Trend Finder filters.** Pill chips, one radio group per question: Stat (each with how many players have that line),
Side, Last (5/10/15/20 games), Hit at least (the counts that window allows, e.g. 3, 4 or 5 of 5), Where, Rest and Sample
(the minimum games). Player group, a custom line, opponent, after a win or loss, minutes, teammate and defense sit under
"More filters", which counts the ones that are on. A sentence under the pills says what the list answers. Results sort
by edge (default), hit rate, sample (decided games) or avg vs line (the average's margin past the line),
`sort=rate|n|avg` in the address. The default edge order keeps at most 2 rows per player (`flTrend.vary`).
Each row has a why line (`flTrend.why`): the trend in short plus the one season split that backs it most, only when that
split has 5+ decided games and clears 60%: "Over 25.5 points in 9 of last 10, 16 of 20 on the road".

**Edge (from the model, PR 198).** `flTrend.edge(model, row)`: the row's hit rate shrunk toward how often that stat's
side usually clears across every player's games, `(hits + k·m) / (decided + k)` with the stat's prior from
`model/params/props_prior.json` (the pool sends it as `prior`, via `propprior.prior`), minus the market's no-vig chance
for the side at that exact line (the pool sends `pOver` per line, books averaged, `propprior.market_side`), in points.
Trend Finder rows use the trend's own games; a streak uses its last 10 at tonight's line, the same as the board's
`edgeMkt`. Every Trend Finder and Streaks row shows an Edge chip with n ("Edge +6.1 · n 10", green at +2 or more,
red at −2 or less), its tooltip spelling out both numbers. A line no book prices both ways, or a line the reader typed,
shows "No price · n 10" and sorts after the priced ones by shrunk rate. Streaks sort by longest run (default), edge
(`sort=edge`) or hit rate (`sort=rate`, the chosen window's rate, most decided games next).

**Chips.** The filters are the Prop Board's chips (`kit-chip`, one labelled row per question, a radio group each with one
tab stop and arrow keys). Trend Finder: Prop (with a count of players per prop), Side, Hit rate over (L5, L10, L15,
L20), Hit at least, Where, Rest, Sample, then Sort by above the results. Streaks: Prop (every prop, or one, with its line
count), Streak length (3+ to 10+), Hit rate over (L5, L10, L20: `win=5|20`, default 10; each row's rate badge follows it),
Hit rate at least (Any, 60%, 70%, 80%: `rate=0.6|0.7|0.8`, counted only with 5 or more decided games in the window),
Streak, Position, Sort by. The sport pills are the Lab's own (Lab Core's `flLabUI`), the same on every Lab page.

**How to read this.** One line at the top of each page (`.lt-howto`, the Prop Board legend's look): what a row or card
is and what %, n and Edge mean, then the bar key (Hit, Miss, The line) and "How to read a chart" (the Glossary's live
example) on the pages that draw bars.

**Matchups.** One ranked table per position (`pos=`), for each defense's last 10 games (default; a game is a day a pooled
player faced that team) or this season (`win=season`), tonight's opponents or every team. Rank chips: top third green
(easy), bottom third red (tough), the middle plain, each with its rank in words for screen readers. Every row shows the
average allowed, the margin over those players' own average and n (player games in g games). Teams under 5 player games
are listed under the table as not ranked. Tonight's games come from the pool's opponents (the schedule event the market service matched for each line, so a book
that leaves the opponent blank doesn't matter) together with the market feed's own team and opponent per open line. "Colour
for: Overs / Unders" (`side=under`) colours Allowed and Vs own avg with the Lab's heat (green helps that side, red hurts it,
stronger the further from even) and flips the rank chips; "Sort by" (`sort=n|team`) is best for the side (default), most
player games or team, marked on its column (`aria-sort` and an arrow) and named in the caption. A defense playing tonight has a "MIN props" link to the Prop Board filtered
to the players facing it in this stat (`#/lab/explorer?sport=nba&stat=pts&team=MIN`; the team value is the board's own,
read from the market feed, else the pool's); a defense without a game says "No game tonight". With nothing to rank it says so in a sentence and offers every team or the
season. `flMatchups.table(sport, stat, { last: 10 })`; `rank()` keeps reading this season.

**Split cards.** At the top of a player's splits: Last 5 vs season, Home and away, Rest (back-to-back, 1 day, 2+ days)
and Vs defenses (last 10 against the toughest and the softest third, up to 10 teams each). Each row: rate with hit of
decided and n, or n alone under 5 games, and its last games as bars. Under each title, one plain line from the card's
own rows (`flTrend.takeaway`): "More goals at home: 0.9 vs 0.4 goals, n = 12/11", "Up lately: 31.2 points in the last 5
vs 27.4 this season, n = 5/40", "Best on 2+ days of rest: …". Two averages are "about the same" unless they differ by
10% of the larger; a split under 5 decided games is left out of the card, a card needs two splits left to compare, and a line under the
cards counts what was left out. The "Every split" table and the player tools (rest and travel, teammate out, defenses)
leave such rows out the same way, each with a count ("3 rows left out: not enough games to rate (5 needed)"). Rates use
the shared `--k-hit` / `--k-miss` colours the bars use.

**Player tools on the Splits page.** Under the splits table, five sections, each with a "?" that says how it is counted
and n on every number. Chips at the top jump to each one.

| Section | What it shows | Hidden when |
|---|---|---|
| Hit-rate heatmap | each stat with a line (rows) × L5, L10, L15, L20, season (columns): hit rate vs that stat's line, coloured from the miss colour through grey to the hit colour; a row button switches the page to that stat | a cell has fewer than 5 decided games, or the player has not played that many |
| Line vs history | where the line sits in the player's season (or last 20): percentile, median, range and a histogram with the line marked | under 5 games |
| Rest and travel | back-to-back at home and away, 3+ days of rest, 3rd+ game of a road trip, first game home after a trip | a row under 5 games (shown greyed with its n) |
| Teammate out | each pooled teammate: this player's rate in games that teammate missed vs games they played, from stored box scores only | fewer than 5 games without them; a teammate whose record never shares a game with this player is listed as unmatched |
| Soft or tough defenses | last 10 games vs the 10 teams that allow the most (soft) or least (tough) to this position in this stat (defense vs position) | fewer than 6 ranked teams, or under 5 games against a set |

Trend Finder also takes `def=soft|tough` ("…against soft defenses").

**Which sport opens.** An address with `sport=` wins. Otherwise, when Lab Core's shared picker is on the page
(`flLabUI.sport.pick`), it decides and its note is shown. Until then: the Lab home's pick (`fl.labSport`) or this page's
last pick, if that sport has open lines; else the sport with the most open lines; and if a sport's pool comes back
empty, the next busiest. A pick here is shared back as `fl.labSport` with an `fl:labsport` event.

**Sports with no lines.** Each page asks the verified market feed (`flMarkets.list`) for today's open lines once, then
opens on a sport that has some. Sports with 0 open lines are left out of the pills (never a "0"); the sport on screen
stays, greyed, with "No lines today" in place of a count, and it shows a single line, "No NBA lines logged yet today.", with a button to the busiest
sport ("Show NHL · 12 lines") instead of an empty table. Nothing is filled in.

**Variety.** Trend Finder and Streaks keep at most 2 rows per player (`flTrend.vary(rows, { per: 2 })`); inside a run of
equal rows, stats take turns, and an under 0.5 row whose games are all 0 goes last. A note under the list says how many
are hidden, with a switch to show every one. Every game chart passes `zeros: 'label'` to `flKit.bars`, so a 0 is a
short stub in its result's colour with "0" over it, and a chart whose games are all 0 also says "0 in all 10" under it.

**Row actions.** Every Trend Finder and Streaks row has one-tap Watch and Add to slip (`flLabActs.html`, labacts.js),
and every streak a why line with n: "Over 25.5 points in 10 straight, n = 40 on record, 16 of 20 on the road".

**Phones.** The Lab's tab strip scrolls and rests on whole tabs: a tab the strip's edge would cut is see-through until
it scrolls in (`data-cut`, labpage.js `navEdges`), so no label shows as "W…"; More lists every page. At 640px and under,
rows become cards (name and why line first, then the line, rate, bars and actions), and
the Splits records, the heatmap and the Matchups ranking become stacked cards: the row's name on top, each value under a
small label (`data-l`), so no column is clipped at 390px. Tables that stack carry the class `lt-stk`.

**Header.** With `flLabUI.head` on the page, the shared Lab header is used (eyebrow, title, Copy link and help actions)
with this page's "?" in its `extra` slot; otherwise the page draws the same pieces itself. The page's own tab row is
gone: the Lab's sub-navigation covers it.

**Loading the pool.** `/api/lab/pool` is fresh for 15 minutes. An older pool (up to 6 hours, kept on disk across a restart)
is answered at once (`stale: true`) while one full read runs behind it, and the page asks once more 30 seconds later to
pick it up; a loop re-reads every sport asked for in the last 6 hours every 10 minutes (`labtrends.read`, `warm`). A cold
read with nothing kept answers within 25 seconds in all (the lines and the schedule come out of the same 25 seconds) with
the players read so far (`partial: {read, of}`), and the page asks again 40 seconds later. A failed re-read keeps the last
good pool. The browser's saved copy is for a failed request only, and the failure's own text goes to the console
(`[lab pool]`).

**Updated.** Every page has one `role="status"` line under the sport pills with a clock and the time its numbers were
read (the pool's `at`, with the date when it isn't today):
- live: "Updated 8:41 PM · lines and games are read again every 15 minutes"
- the server's kept copy: "Updated 7:12 PM. A newer read is on its way and replaces this in about a minute."
- a cold read that holds some players: "Updated 8:41 PM · read 28 of 40 players so far. The rest are added in about a minute."
- this device's saved copy: "Showing the copy from 7:12 PM while the latest loads…", or, when the request failed,
  "Couldn't refresh just now. Showing the copy from 7:12 PM. Try again"

**Next game.** The pool carries each team's next game from the schedule the market service already reads
(`next: {TEAM: {start, opp, home}}`, three days back to eight ahead; finished, postponed and cancelled games skipped). A
Matchups row whose defense has no props tonight says "Next game Thu, Dec 11 @ BOS" (or "No props yet Tonight 7:30 PM vs
BOS"), "Nothing on the schedule this week" when the schedule has none, and "No props tonight" only when the schedule
didn't load. The Splits header says "MIN · next game Thu, Dec 11 @ BOS" when the player has no game tonight. A line the
market service matched to no game takes the team's next game as its opponent when that game is within 20 hours.

## Data: `GET /api/lab/pool?sport=` (labtrends.py)

No new source. The posted lines are the board's (`discord_bot.dfs_lines`) and the games are the Lab player screen's
(`discord_bot.load_player`, deepened like the board). For the 40 players with the most lines: up to 82 games each with
every non-deep stat, home or away, the team's result (W/L/D), minutes and the opponent (ESPN abbreviation), plus each
posted line marked `open` by the verified market service's own rule, `markets.evaluate()`. It is called read-only: the
market record is never written, so the board's "Taken off the board" list is untouched. Cached 15 minutes.

```
{ sport, at, fetched, cols: ["pts", ...], labels: { pts: "Points" },
  slate?: "YYYY-MM-DD",   // only when no line is open: these are the last slate's lines, each with slate: true
  players: [{ name, team, teamName, opp, pos, photo, fid, start, lines: [{ k, line, books, open, why, start, slate? }],
              g: [[when, opp, home 1/0/null, res, minutes, v(cols[0]), v(cols[1]), ...]] }] }
```

## Rules the numbers follow (trendcore.js)

- A hit clears the line on the chosen side; a game on the line sits out of the rate (as `labcore.splits`).
- Under 5 games nothing is rated: the row says "Too few games to rate" with its n. Every rate shows its n.
- Trend Finder uses only open lines (or a line the reader types, labelled "Your line").
- Rest days = whole days between a player's game and their previous one, minus one (0 = back-to-back). Gaps over 30
  days are left out of the rest and "after a result" filters.
- "After a loss" reads the result of the player's previous appearance.
- With or without a teammate counts only games inside the teammate's own record: a game counts as "with" when the
  teammate played the same opponent the same day. Only players with lines today are in the pool, so the teammate list is
  theirs.
- Defense vs position: this season's games (back to the first gap of 90+ days) of every pooled player in a group.
  Groups: NBA and WNBA guards/forwards/centers; NFL QB/RB/WR/TE; NHL centers/wingers/defensemen/goalies; MLB pitchers
  and hitters; soccer has no positions on record, so one group. The pool is the players with lines today, so a cell
  says how many games and players it rests on.

## Trend of the day (for the Lab home)

```js
flLabTrends.ofTheDay(sport, { n: 3 }) -> Promise<card[]>   // computed from the pool, no extra request after it
flLabTrends.renderToday(el, { sport, n: 3, title })      // draws them: skeleton (8 s at most, then a slow state with
                                                         // Try again), empty, error, or the cards
card = { kind: 'trend'|'streak'|'history'|'matchup', sport, name, team, opp, pos, photo, k, stat, line, side, start,
         values /* last 10, oldest first */, slate, n, hit, dec, rate, title, sub, href, id }
```

Candidates: L10 hit rate 80%+ with 8+ decided games; an active streak of 5+; the line in the bottom or top 20% of 20+
games; or an opponent ranked top 3 in what it allows to the player's position (6+ ranked teams). One card per player,
kinds mixed, strongest first. Every card says its n and links to the Splits page for that player, stat and line. Rule
based only: no model and no AI.

## Shared pieces (for the Prop Board, the player prop page and anyone else)

```js
flPool.load(sport) -> Promise<model>          // one read per sport, kept 10 minutes; flPool.get(sport) -> model | null
flPool.status(sport) -> { pending, failed, cached }   // a saved (cached) model draws while the fresh one loads
flMatchups.load(sport) -> Promise<void>
flMatchups.rank(sport, stat, opp, pos?)       // -> { rank, of, n, diff, avg, grp } | null (pos null: all positions; null under 5 games)
flSplits.mount(el, { sport, name, stat, line, side, opp, games? })
                                              // the tabbed splits module: Recent (L5/L10/L20/season), Home and away,
                                              // vs opponent, By rest, Teammate (with/without, picker from the pool).
                                              // games: newest first { v, date, home, opp|oppAbbr, min } (the Lab player
                                              // screen's shape works); without games it uses the pool, so no Lab search
                                              // is spent. Arrow keys move along the tabs.
flSplits.html(games, o)                       // the markup only
flSplits.table(games, o)                      // every split in one compact table, a heading row per group (the Splits page)
flTrend.*                                     // the pure maths: parse, find, streaks, dvp, affected, split, toQuery/fromQuery,
                                              // heatmap, distribution, restTravel, mateOut, vsDefense, defTeams, ofTheDay
```

Styles: `.lt-*` and `.sp*` in `pages.css`, built from the `--k-*` kit tokens. Tests: `tests/trendcore.test.js`,
`tests/test_labtrends.py`, `tests/ui_lab_trends.test.js` (stand-in pool in `tests/fixtures/lab_pool.js`).
