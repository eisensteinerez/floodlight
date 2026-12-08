# Backtest: nba game winner, basketball-page-1

> [!warning] Synthetic data
> This run used the made-up fixture in tests/fixtures/backtest (tools/backtest_fixture.mjs). It tests the harness. It says nothing about how the model does on real games.

| | |
|---|---|
| Model | basketball-page-1 |
| Market | nba moneyline |
| Picks read | 613 |
| Scored | 592 (21 skipped: noHistory) |
| From | the start of the data |
| Data | game results (date, teams, score) with the opening and closing no-vig home chance and the stored prices |

## Scores (lower is better for Brier and log loss)

| | n | Brier | Log loss | Accuracy | Said | Won |
|---|---:|---:|---:|---:|---:|---:|
| **Model** | 592 | 0.211 | 0.610 | 67.4% | 56.8% | 58.6% |
| League average (walk-forward) | 592 | 0.245 | 0.683 | 58.3% | 56.8% | 58.6% |
| Market, no vig | 592 | 0.201 | 0.587 | 69.3% | 58.0% | 58.6% |
| Model on the same priced picks | 592 | 0.211 | 0.610 | 67.4% | | |
| Always the favourite (walk-forward) | 592 | 0.214 | 0.620 | 69.3% | | |

**Does not beat the market (same picks) on log loss.**

## Calibration (10 buckets)

| Model said | n | Said | Won | 95% range |
|---|---:|---:|---:|---|
| 10–20% | 5 | 17.5% | 20.0% | 3.6% to 62.4% |
| 20–30% | 37 | 25.8% | 40.5% | 26.3% to 56.5% |
| 30–40% | 85 | 35.0% | 32.9% | 23.9% to 43.5% |
| 40–50% | 89 | 45.5% | 42.7% | 32.9% to 53.1% |
| 50–60% | 112 | 55.0% | 58.9% | 49.7% to 67.6% |
| 60–70% | 104 | 65.2% | 68.3% | 58.8% to 76.4% |
| 70–80% | 98 | 75.3% | 77.6% | 68.3% to 84.7% |
| 80–90% | 56 | 83.8% | 82.1% | 70.2% to 90.0% |
| 90–100% | 6 | 91.3% | 100.0% | 61.0% to 100.0% |

## Money and the closing line

| | Bets | Units | ROI |
|---|---:|---:|---:|
| Every scored pick at its stored price | 592 | -65.65 | -11.1% |
| Only where the model beat the market | 211 | 3.29 | 1.6% |

Mean closing-line movement toward the pick: 0.02 points over 592 picks.

## What this sample can say

With 592 outcomes a hit rate has a 95% range of about ±4.0 points, so a log-loss difference under about 0.041 between two models on these picks is within noise.
