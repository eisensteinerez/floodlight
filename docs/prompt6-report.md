# Prompt 6 report: one model package, ledger fields, a backtest harness

> [!summary] In plain words
> The site's probability math now lives in `/model`, one file per sport plus shared math, and every page gets exactly
> the same numbers as before (27 pinned cases, unchanged). Each new pick now also saves what the model said on its own,
> what the market said, what was shown and the market's closing chance, beside the receipt so every old receipt still
> verifies. A backtest command scores a model walk-forward against three baselines and writes a report to `/reports`.
> It ran on a made-up fixture only, because this copy has no production results; what the real ledger can prove is
> below.

## What changed

| Section | Commit | What |
|---|---|---|
| 6.0 pins | d05859c | `tests/model_pins.json`: 27 cases over every page model and the meter, taken before anything moved (`tests/ui_dec8/p6_model.test.js`). |
| 6.1 `/model` | d05859c | `base.js` (normal curve, odds, margin removal, Brier, log loss, calibration, Wilson) and `soccer`, `basketball`, `football`, `baseball`, `hockey`, `tennis`, `fight` (UFC and boxing), `props` (the meter). Pure functions, named constants in `C`, a `VERSION` each. `predict`, `bbPredict`, `bsPredict`, `hkPredict`/`hkGrid`, `fbPredict`, `tnPredict`, `ufcPredict`, `bxPredict` and `flMeter.judge` are now thin adapters. A new `model` bundle; `PUBLIC_FILES` updated. |
| 6.2 source of truth | a6cd40b | `forecaster.py` is named the source of truth for graded match picks and stamps `MODEL_VERSION` on each forecast. `tests/test_model_parity.py` checks the shared math (normal curve, Poisson, American odds, margin removal) against `model/base.js`. |
| 6.3a frozen receipts | ba57596 | `tests/fixtures/receipts_before_p6.json`: four receipts made by the code before this prompt (prop and match, with and without backfill). |
| 6.3 ledger fields | 69cd52f | `modelInfo` on each new prop (`propbook.py`) and match pick (`record.py`): `model_version`, `model_prob`, `market_prob`, `market_provider`, `market_at`, `blended_prob`, `close_market_prob`, `close_at`. Outside the receipt, so its fingerprint does not change. `gradebook.merge_entry` carries it (the earliest copy's numbers stand; the latest close wins). Nullable, no backfill. |
| 6.4 backtest | be7b4f5 | `tools/backtest.mjs`: props replay, game replay (NBA moneyline) and `--ledger` mode; the regression gate; a seeded synthetic fixture. |
| 6.5 price archive | ff0926a | `linehist.py` keeps one row per started game in `price_archive.json` (opening and closing median no-vig chance), so prices outlive the 14-day line history. |
| 6.6 docs and reports | 9bf7e04 | `model/README.md`, the first two reports in `/reports`. |

## Source of truth

`forecaster.py` makes the match forecasts that are graded (`record.json`), and the page shows them whenever they exist.
The page models in `/model` make every other prediction on the site, which is shown but not graded. The page and
server soccer and football models differ (shrinkage 4 vs 5 games, home edge 1.10/0.92 vs 1.12/0.88, Dixon-Coles,
venue split, head-to-head). They were left as they are, because this prompt may not change a published number. The
README lists every difference; bringing them together is a model change for Prompt 8, through the backtest.

## Old receipts and the merge

- `tests/test_model_ledger.py`: the four frozen receipts still verify with the new code; a new prop and a new match pick
  carry `modelInfo` (fixture below); an old record without `modelInfo` merges with a new one; the sealed round trip
  through `site_grader.py` keeps it.
- Neon (`storage.py`) and the `record-data` branch store each ledger as one JSON document, so the new field is carried
  with no schema change.

A newly locked prop, from the test:

```json
"modelInfo": {"model_version": "props-meter-1", "model_prob": 0.61, "market_prob": 0.52,
  "market_provider": "draftkings", "market_at": "...", "blended_prob": 0.61,
  "close_market_prob": 0.55, "close_at": "..."}
```

For props, the shown chance is the meter's own (the site does not blend props with the market), so `model_prob` and
`blended_prob` are the same number.

## The backtest

```
node tools/backtest.mjs --sport nba --market points --props propbook.json --logs logs.json [--from 2026-10-01]
node tools/backtest.mjs --sport nba --market moneyline --games games.json
node tools/backtest.mjs --ledger --record record.json --props propbook.json
```

Each report has the sample size, Brier score, log loss, accuracy, a 10-bucket calibration table, units and ROI at the
stored price, the mean closing-line movement, and three baselines: the market's no-vig chance (the model is scored on
the same picks beside it), the walk-forward league average, and always the market favourite. The verdict says better
only when the model beats the baselines on log loss. `--ledger` reproduces `tools/calibration_gap.py`'s Brier and log
loss from the same files (`tests/test_backtest_ledger.py`).

On the **synthetic** fixture (it tests the code, not the model):

| Run | n | Model log loss | Market | Favourite | League avg | Verdict |
|---|---:|---:|---:|---:|---:|---|
| NBA points props | 485 | 0.666 | 0.621 | 0.652 | 0.702 | does not beat market or favourite |
| NBA moneyline | 592 | 0.610 | 0.587 | 0.620 | 0.683 | does not beat market |

Regression gate: `tests/backtest_gate.test.js` fails when either reference run's log loss gets worse by more than 0.005
(`model/backtest.config.json`). It also checks that the replay never reads a game on or after the pick's day.

## How much the real ledger can prove

At the last count there are about **76 graded props and 57 graded match forecasts**.

- **What it can show:** a large miss. With 76 picks the 95% range on a hit rate is about ±11 points; with 57, about
  ±13. A model that says 71% and hits 55% would stand out.
- **What it cannot show:** that one model beats another or the market. Log-loss differences between decent models are
  around 0.01 to 0.03; telling those apart takes many hundreds to a few thousand picks. Per-sport or per-bucket splits
  (10 to 30 picks each) are leads, not findings.
- **So:** use the props replay, which can score every past line against rebuilt game logs (hundreds of picks a week in
  the NBA), not only the picks the site happened to publish. The live record checks the result; the replay compares
  models.

## Missing history, and what now stores it

| Needed | Before | Now |
|---|---|---|
| Model-alone, market and closing chance per pick | not stored | `modelInfo` on each new pick |
| Model version per forecast | not stored | `version` on server forecasts, `model_version` on picks |
| Player game logs before each pick | not stored | not needed: ESPN keeps them, so the replay can rebuild them for any date |
| Opening and closing game prices | kept 14 days | `price_archive.json`, one row per game, up to 20,000 rows |

## Tests

| Suite | Result |
|---|---|
| pytest (with 4 parity, 5 ledger, 1 backtest-ledger and 2 price-archive tests) | 310 passed |
| Node: backtest gate | 6 passed |
| Node: data client, core, correlation, labcore, market, markets feed, parlay, record widget, soccer rank | all passed |
| Browser: p6 model pins (27 cases) | passed |
| Browser: p2 to p5, ui_lab, ui_daily, ui_growth, u1 to u8 | all passed |
| Browser: ui_a11y | 15 of 16 in the full run; test 13 lost its probe button to an overlay re-render (a timing flake, no model code involved). Re-run alone: 16 of 16, twice. |

The full run first showed that `core.test.js` and `markets_feed.test.js` load `meter.js` on its own, without the new
model file. Fixed in 6.7: under Node, `meter.js` loads `model/props.js` itself, and the browser-style test loads the
files in page order. Both pass. `node tools/build.mjs --check`: dist is up to date.

## Design skills

None. This prompt changed no screen.

## Open items

- Run the backtest on the production ledger (`/api/props/record?receipts=1`, `/api/record?receipts=1`) and the rebuilt
  game logs, then replace the synthetic reference with a real one.
- Prompt 8: bring the page and server soccer and football models together, through the backtest.
- Carried over: the Render probe and a memory check on Render.
