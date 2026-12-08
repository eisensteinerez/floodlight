# Backtest: nba points props, props-meter-1

> [!warning] Synthetic data
> This run used the made-up fixture in tests/fixtures/backtest (tools/backtest_fixture.mjs). It tests the harness. It says nothing about how the model does on real games.

| | |
|---|---|
| Model | props-meter-1 |
| Market | nba pts |
| Picks read | 485 |
| Scored | 485 |
| From | the start of the data |
| Data | propbook (graded props: line, side, result, first market and price, closing market) and player game logs |

## Scores (lower is better for Brier and log loss)

| | n | Brier | Log loss | Accuracy | Said | Won |
|---|---:|---:|---:|---:|---:|---:|
| **Model** | 485 | 0.237 | 0.666 | 61.6% | 50.5% | 52.2% |
| League average (walk-forward) | 485 | 0.254 | 0.702 | 50.9% | 53.8% | 52.2% |
| Market, no vig | 485 | 0.216 | 0.621 | 65.2% | 50.6% | 52.2% |
| Model on the same priced picks | 485 | 0.237 | 0.666 | 61.6% | | |
| Always the favourite (walk-forward) | 485 | 0.230 | 0.652 | 65.2% | | |

**Does not beat the market (same picks), always the favourite (same picks) on log loss.**

## Calibration (10 buckets)

| Model said | n | Said | Won | 95% range |
|---|---:|---:|---:|---|
| 10–20% | 1 | 17.8% | 0.0% | 0.0% to 79.3% |
| 20–30% | 12 | 27.1% | 41.7% | 19.3% to 68.0% |
| 30–40% | 66 | 35.2% | 36.4% | 25.8% to 48.4% |
| 40–50% | 145 | 45.2% | 41.4% | 33.7% to 49.5% |
| 50–60% | 165 | 54.7% | 59.4% | 51.8% to 66.6% |
| 60–70% | 80 | 63.4% | 67.5% | 56.6% to 76.8% |
| 70–80% | 16 | 73.1% | 75.0% | 50.5% to 89.8% |

## Money and the closing line

| | Bets | Units | ROI |
|---|---:|---:|---:|
| Every scored pick at its stored price | 485 | -9.15 | -1.9% |
| Only where the model beat the market | 238 | -10.78 | -4.5% |

Mean closing-line movement toward the pick: 0.24 points over 485 picks.

## What this sample can say

With 485 outcomes a hit rate has a 95% range of about ±4.4 points, so a log-loss difference under about 0.045 between two models on these picks is within noise.
