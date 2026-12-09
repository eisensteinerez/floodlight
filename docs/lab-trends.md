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
(`flTrend.sentence`), and a minimum-games filter (5, 8, 10, 15, 20). The mini bar charts are the shared kit's
`flKit.miniBars(games, line, side, o)`.

**No lines yet.** When no line is open (the morning before lines post, or after the last game started), the pool is the
most recent slate in the verified market record, each prop at its last line before the game, and the response says
`slate: "YYYY-MM-DD"`. Every page shows a note ("No lines are posted yet today. Showing the last slate, Tue, Dec 8")
and every "tonight" becomes "on Tue, Dec 8". The pages are never empty while any slate is on record.

Every address holds the whole state, so Copy link and Back reproduce the screen exactly.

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

## Shared pieces (for the Prop Board, the player prop page and anyone else)

```js
flPool.load(sport) -> Promise<model>          // one read per sport, kept 10 minutes; flPool.get(sport) -> model | null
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
flKit.miniBars(games, line, side, o)          // (kit.js) the small bar chart of the last games against the line
flTrend.*                                     // the pure maths: parse, find, streaks, dvp, affected, split, toQuery/fromQuery
```

Styles: `.lt-*` and `.sp*` in `pages.css`, built from the `--k-*` kit tokens. Tests: `tests/trendcore.test.js`,
`tests/test_labtrends.py`, `tests/ui_lab_trends.test.js` (stand-in pool in `tests/fixtures/lab_pool.js`).
