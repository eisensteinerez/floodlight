# Floodlight statistical definitions

Owner: W6 "Statistical consistency and trust" (premium redesign v3, Dec 13 2026, brief Part 15). Every number a page
shows about a prop or the record is defined here, with the exact rule the code uses. Two places that show the same
quantity must call the same function; two different quantities get two different labels. Tests that pin these rules:
`tests/redesign/trust_definitions.test.js` (node --test), `tests/redesign/lab_statread.test.js`,
`tests/test_definitions.py` (Python and JavaScript rounding agree), `tests/record_math.test.js`,
`tests/test_record_honesty.py`.

Shared code: `statread.js` (`flRead`: history words, the Model estimate, the market estimate, percentages),
`recordmath.js` (`flRecordMath`: the record's arithmetic), `fmt.js` (`flFmt`: numbers, plurals, dates, times, vs/@).

## Descriptive statistics (history, never a forecast)

| Term | Rule | Code |
|---|---|---|
| **Sample** | The games a figure is counted over, named in words ("last 10", "this season", "vs PHI"). Newest first. | `flRead.describe({ window })` |
| **Sample size (n)** | Games played in the sample: a value was recorded. A DNP is not part of n. Under 10 games the page adds "Small sample (n games)". | `describe().n`, `.small`, `flRead.SMALL = 10` |
| **DNP** | Did not play (no value, `null`/`undefined`). Left out of n, the hit rate, the average and the median; never counted as a zero. Charts draw an outlined placeholder. | `describe().dnp` |
| **Missing data** | A value the feed did not give is a DNP for counting purposes, and the page says what is missing in words ("No game log yet", "no market price"). Nothing is filled in or estimated. | |
| **Push** | The value equals the line exactly (only possible on a whole-number line). Neither a hit nor a miss: left out of the hit rate's denominator, named in the words ("· 1 on the line"). | `describe().push` |
| **Historical percentage (hit rate)** | hits ÷ (hits + misses), for the side shown. Pushes and DNPs are out of the denominator. Shown as a whole percent with its count ("8 of 10", "80%"). Worded as history: "Over 3.5 in 8 of last 10 (80%)". Never "chance tonight". | `describe().pct`, `.words.hit`, `.words.count` |
| **Average** | Mean of the played values in the sample. One decimal, always ("3.0", never "3" beside "3.8"). | `describe().avg`, `flRead.dec1`, `flFmt.avg` |
| **Median** | Middle played value; for an even count, the mean of the two middle values (e.g. 2 and 3 → 2.5). One decimal, always. | `flRead.median`, `flRead.dec1` |
| **Season** | Games on or after the league's season start (`discord_bot.season_start`: NBA/NHL 1 Sep, NFL 1 Mar, soccer 1 Jul, UTC), and the Lab's season filter names seasons by the game's calendar month (`lab.html prepGames`). | `lab.html inRange('szn')` |
| **Head-to-head (H2H)** | Every loaded game against the opponent (the next opponent by default, or the one picked), matched on full name or abbreviation (`sameOpp`), after the page's filters. The window is named "vs PHI". | `lab.html inRange('h2h')`, `describe({ window: 'vs PHI' })` |
| **Displayed side** | Every hit rate, model estimate and market estimate is for the side the page shows (Over/Under, Yes/No). The market's chance is stored for the over and turned to the shown side; the model's other side is its complement. | `describe({ side })`, `flRead.estimate` |
| **Tone colour** | Green over 55%, red under 45%, neutral between. Colour repeats the number; it is never the only signal. | `flRead.tone` |

## Estimates (forecasts, always labelled as estimates)

| Term | Rule | Code |
|---|---|---|
| **Model estimate** | Floodlight's chance for the shown side of a prop. The props meter (`model/props.js judge`: recency-weighted hit rate blended with the recency-weighted average and spread against the line, nudged for the opponent and recent minutes) over the 60 most recent games with a value, on the published options only (line, side, yes/no, stat, opponent; venue, date and sport are added only when props model v2 is switched on). The side the model leans to (over 50% on its own) goes through the calibration map for `prop:<sport>:<stat>` (`model/calibrate.js pickSide`, fitted on graded picks, used only when it beat the raw chances on held-out picks). The other side is 100% minus that. It ignores the page's filters (filters change the history, not this estimate). Same number on Home, the Prop Board and its quick view, Predictions, the Lab overview, share images and the Lab player page. | `flRead.estimate` = `edge.js propPick` `ours` |
| **Projection** | The meter's expected value for the next game (`mu`). One decimal. Labelled "Projection · model". | `estimate().mu` |
| **Market estimate** | The books' chance for the shown side at exactly this line, from a two-sided price with the margin taken out (`dfs.py`: over ÷ (over + under) implied), averaged when several books price it. Null when no book prices both sides; then there is no edge. Labelled "Market estimate" in the Lab, "Market" on boards. | `flRead.market` = `edge.js` `market` |
| **Edge** (project decision msg-22, `docs/props-ranking-fields.md`) | Model estimate − market estimate, in whole points, **each chance rounded to a whole percent first**, then the difference. Null without a market estimate. The last-10 measure is "Hit rate vs market", never called Edge; the ranking score is "Supported edge". Unchanged by this workstream. | `edge.js` `edge`, `flMarket.edge`, `propbook.py _pct` |
| **Confidence / uncertainty** | Three distinct things, each with its own label: (1) the meter's `conf` (High: 20+ games and an effective sample of 10+; Medium: 10+ games; Low: fewer), shown only as "n games" beside an estimate, never as "High confidence" beside a 50–60% chance; (2) the supported edge's `confidence` 0–1 (sample, absences, checks; words strong/moderate/limited, `market.js supported`); (3) ranges: a prop's likely range is one standard error either side of the estimate (evidence panel), the record's hit-rate range is a 95% Wilson interval, ROI's a seeded 95% bootstrap. | `model/props.js`, `market.js`, `evidence.js`, `recordmath.js wilson, roiInterval` |

## The record (graded picks)

| Term | Rule | Code |
|---|---|---|
| **Graded result** | A pick whose game has started and that the grader marked hit (`won`) or miss (`lost`) from the final score or box score, on the line it was published at. Only graded picks count. | `history.js graded` |
| **Push (record)** | Landed on the line, or a tie in a match pick. Listed, never counted as a hit or a miss. | `history.js stats().push` |
| **Void** | Did not play, postponed or cancelled. Listed, never counted. | `stats().void` |
| **Not graded** | The result could not be found for certain. Listed, never counted; on the "waiting too long" list after 6 hours. | `recordmath.overdue` |
| **Record hit rate** | won ÷ (won + lost). Shown from 25 graded picks ("Early results" below that), with "Limited sample" under 100. Game picks and player props are never added together. | `history.js tier`, `kindRecord` |
| **Likely range** | 95% Wilson interval for that hit rate with that many picks. | `flRecordMath.wilson` |
| **Units / ROI** | 1 unit a pick at the saved book price (else at the market's no-vig chance); a hit pays decimal − 1, a miss −1. Picks with neither price nor market chance count toward the hit rate, not units. ROI = units ÷ priced picks. | `flRecordMath.dec`, `history.js stats` |
| **Break-even** | The hit rate at which the saved prices pay back exactly: mean of 1/decimal (52.4% at −110). | `flRecordMath.breakEven` |
| **Why hit rate and profit differ** | Profit depends on the price as well as the result, so a high hit rate on short prices can lose money and a lower one on long prices can make it. Shown on the track record. | `history.js coverage` |
| **Closing line** | For a prop: the market's chance for our side at the close minus at publication, at the same line, in points (`propbook.clv`, `history.js propMove`). For a match: the market's chance for our pick at kick-off against its chance at our first forecast. "Beat the close" counts picks where it moved our way. | `history.js fromMatch, propMove` |
| **Locked before start** | First saved before the start, locked with those numbers, graded automatically (server or GitHub). Records are never edited in place: a correction is added to the pick's history and the public log. | `history.js verified` |
| **Week (record)** | Monday to Sunday in the viewer's time zone; the current week says "so far". | `history.js weekly` |

## Formatting

| Item | Rule | Code |
|---|---|---|
| **Percentages** | One rule everywhere: `Math.round(x * 100)`, half up, whole numbers, on the computed value. Python's `propbook._pct` (`floor(x * 100 + .5)`) gives the same integers (pinned on a 1,000-point grid). | `flRead.pctNum`, `flRead.pct` |
| **Decimals** | Summary statistics (average, median, projection): one decimal always. Per-game values: each stat's fixed decimals (`flFmt.DEC`: xG 2, fantasy score and rating 1, counts 0). Lines as posted ("3.5", "25"). | `flRead.dec1`, `flFmt.stat`, `flFmt.line` |
| **Home/away** | "vs" at home, "@" away; "vs" when the venue is not known. Never "v" or "at". | `flFmt.vs`, `flFmt.matchup` |
| **Plurals** | "1 hour", "2 hours", "1 push", "2 pushes", "0 voids". | `flFmt.plural` |
| **Ago** | just now (under 90 s), N minute(s), N hour(s) (under 36 h), N day(s). | `flFmt.ago` |
| **Times** | The viewer's own clock with its zone: "12:16 AM ET" (EST/EDT → ET, CST/CDT → CT, MST/MDT → MT, PST/PDT → PT, else the short zone name). | `flFmt.time`, `flFmt.stamp` |
| **Dates** | "Dec 11" this year, "Dec 11, 2025" another year; "Thu, Dec 11" where the weekday helps. A game's date is the league's own calendar day, read as local noon so no time zone moves it to the day before. | `flFmt.date`, `flFmt.day`, `flFmt.gameDay` |

## Model estimate audit (Dec 13 2026)

**Report.** Pascal Siakam, 3-pointers made, 1.5: Home "Floodlight model 65%", player research 61%, historical last 10
80%. The 80% is history (hits ÷ decided games in the last 10) and may legitimately differ from any estimate. The two
model numbers were meant to be the same quantity, both labelled "Model estimate", and were not.

### Every path that showed a prop model probability (before this change)

| Surface | Function and inputs | Calibrated |
|---|---|---|
| Home featured card "Model estimate" (`home.js:683`), "Why it leads" (`home.js:640`), "Best prediction" row (`home.js:1024, 1048`) | `p.ours` from `edge.js propPick` (`edge.js:15–42`): `flMeter.judge(games, { line: r.line, side, yes, stat: r.k, opp: r.opp })` (`edge.js:21`), v1 adds nothing else (venue/date/sport only under props v2, `edge.js:20`); side = the side the model leans to on its own (`edge.js:27–28`); then `flModel.calibrate.pickSide(params, 'prop:<sport>:<stat>', p, n)` (`edge.js:32`). Games: the board row's `games`, up to 60, deepened to older seasons when short (`discord_bot.py:887–902`, `lab.py:919`). Line: the board row's line. Market: books' no-vig `pOver` at that line, averaged (`edge.js:23–24`). Timestamp: board read, cached 5 min (`edge.js:11`) and kept in the browser up to 3 h (`edge.js:67`). Player: the board's player record (`lab.py _who`). | yes |
| Prop Board table "lean" cell (`labboard.js:511`), quick view and phone sheet "Model estimate" (`labboard.js:547, 601`) | `r.lean.chance = p.ours` (`boardcore.js:52`), same `edge.js` pick | yes |
| Lab overview top edges (`labhub.js:132`) | `r.lean.chance`, same | yes |
| Predictions cards, slip, prediction card share image (`predictions.js:101, 539, 804`) | `p.ours`, same | yes |
| Heat badges (`heat.js`, Lab home lists in `labpage.js`) | `p.heat = pct(p.ours)` | yes |
| **Lab player page "The numbers" → "Model estimate"** (`lab.html:843` before, `meterOf` `lab.html:546–551`) | `flMeter.judge` on the **filtered pool** (`pool(k)`: venue, competition, result, minutes, season, rest filters), with `oppExact`, the next opponent as the Lab resolved it, and `nextHome` (venue nudge) whenever the venue filter is off; **no calibration**; side = the side the user picked; games from `/api/lab/player` (fast load: this season and last, then older seasons). The parent page received the same raw number as its heat (`lab.html:732`). | **no** |
| Lab "Market implied" (`lab.html:845` before) | the first offer's `pOver` at the line (not averaged), described as "margin left in" although `dfs.py:169` removes the margin | n/a |
| Old research panel "Form meter" (`research.js:1015–1030`) | a separate blend of L5/L10/L20/season hit rates (35/30/20/15%), labelled "Form meter" with "Strong form / Warm / Coin flip / Cool / Weak form" | n/a (a different, history-only number) |

### Cause

Checked against each candidate in the brief:

- **Different calculation paths and calibration (the cause).** The Lab called the meter raw; every other page used the
  calibrated chance. For NBA 3-pointers the calibration map is isotonic (`model/params/calibration.json`,
  `prop:nba:3pm`): a raw 61% maps to 64.9%, shown as 65%. That is exactly Erez's pair. Rebounds use temperature
  scaling (T 1.13); points have no map, so points already agreed.
- **Different assumptions (a second, smaller cause).** The Lab added the venue nudge (`nextHome`) that the published
  v1 path does not pass; and it read the filtered pool, so any active filter changed the Lab's number only.
- **Different statistical windows.** Not the cause for the estimate: both read up to the 60 most recent games
  (the board deepens to 60). The 80% is the L10 window, history.
- **Different update timestamps / cached data.** Possible on top: Home can show a board kept in the browser for up to
  3 hours, while the Lab reads the game log fresh. After a new game this moves the inputs by one game.
- **Different lines, providers, player identity.** Not the cause in the fixtures: Home opens the Lab with the same
  player, stat, line and side (`edge.js labArgs`); the market differed only when more than one book priced the line
  (first book vs average).
- **Market adjustment.** None in either prop path (no blend with the market); the market only enters the Edge.
- **An actual calculation bug.** No arithmetic error; the bug was two paths for one labelled quantity.

### Reproduction on the fixture data (raw meter → published estimate)

| Player, stat, line, side | Before: Lab (no venue / with venue) | Home, Prop Board, Predictions | After: Lab | L10 history |
|---|---|---|---|---|
| Desmond Bane, rebounds 3.5, under (real Dec 12 log) | 58% / 60% | 59% (temperature) | 59% | 8 of 10 |
| Desmond Bane, 3-pointers 2.5, over | 79% / 80% | 77% (isotonic) | 77% | 9 of 10 |
| Desmond Bane, points 17.5, over | 65% / 64% | 65% (no map) | 65% | 7 of 10 |
| Anthony Davis, rebounds 11.5, over (Home stub's featured play) | 82% / 81% | 84% (temperature) | 84% | 10 of 10 |
| Calibration map alone, NBA 3PM | raw 61% | 65% | | |

(Computed by the same code the browser runs; the Bane "after" figures were also read from the Lab page in the
screenshot harness, the Davis one from the test. `trust_definitions.test.js` pins the 61% → 65% map, the Bane rebounds pair and `flRead.estimate` =
`edge.js` `ours` on all 46 fixture board rows.)

### Decision

They are the same quantity: Floodlight's published chance for that side, the number the record grades and the Edge
is measured from. So they now share one source of truth: `flRead.estimate` (statread.js) takes edge.js's exact steps
(published options, calibration of the lean side, the other side as the complement), and the Lab player page calls
it on every game with the stat, not the filtered pool. One rounding rule (`Math.round(x * 100)`). The Lab's tooltip
says it is the same number Home and the Prop Board show and that filters change the history, not the estimate. The
market figure in the Lab now uses the same averaged no-vig price as edge.js and is labelled "Market estimate".
The Edge definition is unchanged. The old research panel's "Form meter" is a different, history-only number; it is
listed as a request to its owner (rename it to describe history and drop the emotional words, or retire it).

Still to do outside W6's files (requests): `edge.js propPick` should call `flRead.estimate` itself so the two can
never drift (today a test keeps them equal); the venue nudge, if wanted, should be added to the published path (v2
already does) so the Lab and Home gain it together.
