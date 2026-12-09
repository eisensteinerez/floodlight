# Predictions and the Track record (Dec 2026 redesign)

Owned by the Predictions thread. Nothing here computes a forecast: the numbers are forecaster.py's (`/api/forecast/list`,
`/api/forecast/get`), the grades record.py's and propbook.py's, the record's sums recordmath.js's and recordstats.py's.

## Pages

| Address | What |
|---|---|
| `#/predictions` | **Games** (predboard.js): every game with a forecast, grouped by sport then league. Soccer leagues in size order (Champions League, Premier League, LaLiga, Serie A, Bundesliga, Ligue 1, Europa League, …, Israeli Premier League). Day (Today, Tomorrow, Next 7 days), sport, confidence, minimum edge and sort; the filters are kept in `localStorage` `fl.pbF`. |
| `#/predictions/edges` | **Edge board** (predictions.js, unchanged): props and matches ranked by supported edge, slip, follows, fade list, "How we have done". The "?" in the page header explains this board, so on Games it opens this tab. |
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

Units over time uses `--lm-1` (game picks) and `--lm-2` (player props), the line-movement pair, which passes the dataviz
validator on #111316 (lightness band, chroma, CVD ΔE 23.5, normal ΔE 26.0, contrast ≥ 3:1). Hit and miss are the
kit's `--k-hit` / `--k-miss` with a word beside them. No purple.

## Tests

`tests/design/d10_predictions.test.js` (stand-in data in `tests/design/pred_fixtures.js`; `--shots` writes the
before/after pictures to `docs/releases/next`).
