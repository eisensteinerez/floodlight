# Predictions and the Track record (Dec 2026 redesign)

Owned by the Predictions thread. Nothing here computes a forecast: the numbers are forecaster.py's (`/api/forecast/list`,
`/api/forecast/get`), the grades record.py's and propbook.py's, the record's sums recordmath.js's and recordstats.py's.

## Pages

| Address | What |
|---|---|
| `#/predictions` | **Games** (predboard.js): every game with a forecast, grouped by sport then league. Soccer leagues in size order (Champions League, Premier League, LaLiga, Serie A, Bundesliga, Ligue 1, Europa League, …, Israeli Premier League). Day (Today, Tomorrow, Next 7 days), sport, confidence, minimum edge and sort; the filters are kept in `localStorage` `fl.pbF`. |
| `#/predictions/edges` | **Edge board** (predictions.js, unchanged): props and matches ranked by supported edge, slip, follows, fade list, "How we have done". The "?" in the page header explains this board, so on Games it opens this tab. |
| `#/predictions/record` | **Track record tab** (predrecord.js): from `/api/record/stats` only. Kind (Game picks, Player props; never both at once) and window (all time, 90, 30, 7 days); big numbers with n; "Reading this record" (what we said against what we won, whether the gap is inside the likely range, last 30 days); units and hit rate over time; by sport, confidence and prop type; calibration (`flKit.reliability`, `flKit.calGap`). Filters kept in `localStorage` `fl.prrF`. |
| `#/history` (also `#/record`, `#/track-record`) | **Track record** (history.js): a ticker per kind of pick, units over time, calibration, Record by, every pick with its receipt. |

## Row and drawer (predboard.js)

- **Status**: kickoff time and "in 3 h"; Live with the scoreboard's clock (home.js `flHub`, matched by ESPN event id); Final with Hit, Miss, Push, Void or Grading from the record.
- **Model vs market**: two bars on one 0–100 scale, ours in the accent, the market's neutral. Edge = our % − market % in whole points (the same rounding as the Edge board). No two-sided price: "no price", never an invented edge.
- **Confidence**: the forecast's own tag (Strong, Lean, Toss-up) with a three-step signal, so it is never colour alone.
- **Drawer**: win chances (model and market as segmented bars), key numbers (predicted score, over 2.5, both score, margin, total, home and road records, QB status, weather, head-to-head), the two teams (last five, record, lineup strength, missing players, scored/allowed a game, expected goals), how the number moved across readings, and every sentence the forecast saved. Form and records are read back from forecaster.py's own sentences (`soccer_reasons`, `football_reasons`); if their wording changes, that block is simply left out and the sentences still show.

## Our record card (recordcard.js, in the boot bundle)

For Home and the landing page (Landing+Home thread):

```js
flRecordCard.mount(el)                    // the full card: two records side by side, units and a sparkline
flRecordCard.mount(el, { compact: true }) // one line per kind, as in the Predictions header
flRecordCard.html(data, o)                // the pure part, for tests
```

Data: `/api/record/stats?days=0&kind=match|prop` (public, cached a minute); if that does not answer,
`/api/grading/status` gives counts only. Under 25 graded picks a kind shows its record and "Early results", never a
rate or units; 25 to 99 says "Limited sample". The two kinds are never added together.

## Colours

Units over time shows one kind at a time as a single running-total line against a solid zero line: gold (`--k-line`)
above zero and the loss colour (`--k-miss-ink`) below it. There is no filled area, so a losing run reads as a line under
zero, not a red block (Erez's v1.110 review). The hero number says the total in words and the table has every day.
Hit and miss are the kit's `--k-hit` / `--k-miss` with a word beside them. No purple.

## Tests

`tests/design/d10_predictions.test.js` (stand-in data in `tests/design/pred_fixtures.js`; `--shots` writes the
before/after pictures to `docs/releases/next`).

## One set of numbers (Dec 2026)

The chance on a pick is the forecast we publish and grade: forecaster.py's `final` (football blends the team model, the
market and ESPN's forecast, then calibrates; soccer blends the model and the market). It is called **Floodlight** wherever
it sits beside the market: the Games board, the drawer (`flKit.mvm`), the match page's prediction card (predict.js
`splitLine`) and the record. The team model on its own (`snap.model`, `blend.split().model`) is shown only as an
ingredient ("Our team model on its own: 49%"). `blend.gapTag` still reads the model-alone gap, which is what its
threshold is fitted on.

## Edge board loading (Dec 2026)

- The first Date window is decided once the match forecasts are in, not after every sport's player lines.
- Grey cards for 8 s at most (`flSkel.within('pred:edges')`), then a slow state with Try again.
- The status is a dot (green, hollow when a source is late, soft pulse while reading) with "Updated 3 min ago"; the
  detail is in its tooltip and the sources panel. A late source gets one `flFeeds.inline` line.
- Incomplete markets, held props and Taken off the board share one "Data notes" fold at the foot.
