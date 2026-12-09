# Calibration API: `/api/stats/calibration`

How honest our chances are, in a shape the Predictions page can chart (a reliability chart, Brier and log loss against
the market). Owned by the Model thread (`recordstats.calibration` for the live half, `server.calibration_stats` for the
whole answer). Read-only: it reads the graded ledger and two committed backtest reports, and fetches nothing.

```
GET /api/stats/calibration?days=0|7|30|90|365
GET /api/stats                       (same answer, all time)
```

Public, cached for a minute, answered from memory like `/api/record/stats`. The rules of
[`docs/api-record-stats.md`](api-record-stats.md) apply to every live figure: graded picks only, `n` on every group,
`tier` `early` under 25 graded picks with `rate`, `ci`, `said` and `gap` null, reliability ranges `few: true` (rate null)
under 10 picks.

## Shape

| Field | What it is |
|---|---|
| `version` | `calibration-stats-1` |
| `window.days` | the window asked for (0 = all time) |
| `tiers` | `early`, `full` and `reliabilityMin` thresholds |
| `basis` | one sentence on where each half comes from, to show under the chart |
| `live.all`, `live.byKind[]`, `live.bySport[]`, `live.byPropType[]` | one group each, see below |
| `backtest.games.<sport>` | the held-out game report: `games`, `held`, `priced`, `scores`, `reliability`, `switchedOn` |
| `backtest.props[]` | one entry per prop set: `key`, `n`, `held`, `bucket`, `side`, `role`, `map`, `prior` |

A live group: `key`, `label`, `n`, `tier`, `said` (average chance we gave), `rate`, `ci` (95% Wilson), `gap` (rate minus
said, in points; negative means too confident), `reliability` (ranges `Under 50%`, `50–59%` … `90%+`, each with `n`,
`won`, `said`, `rate`, `ci`, `few`), `vsMarket` (`n`, `modelBrier`, `marketBrier`, `modelLogLoss`, `marketLogLoss`, only
picks where both chances were saved), `clv` (closing-line value: `n`, `beat`, `rate`, `moveN`, `move`) and `rated`.

Backtest `scores` per sport: `model`, `recal`, `modelPriced`, `market`, `shown` (and `shownRecal` for soccer), each
`{n, logLoss, brier}`. `reliability` per outcome has the same ten 10-point ranges for the model, the market, what is
shown and the recalibrated model, each with `n`, `said`, `happened`. The backtest reports carry their own date
(`reports/game-calibration-2026-12-09.md`, `reports/props-heldout-2026-12-09.md`); they change only when the
workflows are run again and the `-latest.json` files are committed.

## How to draw it honestly

- Draw a range only when `few` is false; write the `n` beside every point.
- Live and backtest are different things: live is our published picks at posted lines, backtest is held-out games and
  player-games at reference lines. Label them apart; never add them up.
- `vsMarket` compares on fewer picks than `n` (only those with a saved market chance). Show its own `n`.

## Example (all time, 9 December 2026)

```json
{"key": "all", "label": "All picks", "n": 133, "tier": "full", "said": 0.712, "rate": 0.632, "ci": [0.547, 0.709],
 "gap": -8.05, "vsMarket": {"n": 75, "modelBrier": 0.2478, "marketBrier": 0.2374, "modelLogLoss": 0.6943,
 "marketLogLoss": 0.6687}, "clv": {"n": 25, "beat": 10, "rate": 0.4}}
```
