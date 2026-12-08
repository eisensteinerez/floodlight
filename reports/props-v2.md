# Props model v2 against v1

> [!warning] Synthetic data
> Fitted and tested on the made-up fixture in tests/fixtures/backtest (tools/backtest_fixture.mjs). Rebounds, assists and threes there are drawn from a negative binomial with a back-to-back effect built in, and points have neither, so this shows the fitting finds effects that exist and rejects ones that do not. It says nothing about real players. v2 stays off (fl.flag.propsV2) until this runs on the real ledger.

Training days 2026-11-12 to 2026-12-18 (before), test days 2026-12-18 to 2027-01-10. Every number below is on the test days, which the fitting did not choose parameters on (except the keep-or-drop check for each adjustment and the calibration, which is written down as such).

## By stat family (test days; lower is better for Brier and log loss)

| Family | n | v1 log loss | v2 log loss | v1 Brier | v2 Brier | Market log loss (n) | v1 ROI* | v2 ROI* |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| ast | 141 | 0.668 | 0.660 | 0.238 | 0.234 | 0.618 (141) | -30.6% (62) | -28.6% (60) |
| fg3m | 157 | 0.654 | 0.638 | 0.231 | 0.224 | 0.594 (157) | -2.7% (69) | -0.9% (76) |
| pts | 209 | 0.674 | 0.666 | 0.240 | 0.237 | 0.632 (209) | 2.4% (117) | 5.6% (99) |
| reb | 188 | 0.667 | 0.662 | 0.237 | 0.235 | 0.650 (188) | -6.7% (94) | 1.3% (88) |

\* ROI at the stored price, betting the logged side when the model gives it over 50% (bets in brackets).

## Parameters and every decision

### nba:ast

Half-life 45 games, spread negbin, hit-rate weight 0.1, adjustments none, calibrated: false. Trained on 234, tested on 141.

| Idea | Kept | Train log loss | Without | Test log loss | Without | t | Why |
|---|---|---:|---:|---:|---:|---:|---|
| half-life 45, spread negbin, hit-rate weight 0.1 | yes | 0.6550 | – | 0.6592 | – |  | lowest training log loss of the grid |
| adjustment: venue | **rejected** | 0.6550 | 0.6518 | 0.6592 | 0.6628 | 0.84 | lower test log loss, but within chance (t < 1.64) |
| adjustment: opp | **rejected** | 0.6518 | 0.6500 | 0.6628 | 0.6604 | -0.42 | no lower test log loss |
| adjustment: min | **rejected** | 0.6500 | 0.6502 | 0.6604 | 0.6599 | -0.34 | no lower test log loss |
| adjustment: back to back (-12%) | **rejected** | 0.6429 | 0.6502 | 0.6783 | 0.6599 | -2.14 | no lower test log loss |
| calibration (Platt a 0.04, b 1.0963) | **rejected** | 0.6527 | 0.6502 | 0.6580 | 0.6599 | 0.82 | lower test log loss, but within chance (t < 1.64) |

### nba:fg3m

Half-life 45 games, spread poisson, hit-rate weight 0.35, adjustments venue, calibrated: false. Trained on 236, tested on 157.

| Idea | Kept | Train log loss | Without | Test log loss | Without | t | Why |
|---|---|---:|---:|---:|---:|---:|---|
| half-life 45, spread poisson, hit-rate weight 0.35 | yes | 0.6028 | – | 0.6404 | – |  | lowest training log loss of the grid |
| adjustment: venue | yes | 0.6028 | 0.5987 | 0.6404 | 0.6465 | 2.43 | lower test log loss, pick by pick (t ≥ 1.64) |
| adjustment: opp | **rejected** | 0.6028 | 0.6002 | 0.6404 | 0.6372 | -0.95 | no lower test log loss |
| adjustment: min | **rejected** | 0.6002 | 0.5996 | 0.6372 | 0.6376 | 0.52 | lower test log loss, but within chance (t < 1.64) |
| adjustment: back to back (-4%) | **rejected** | 0.5994 | 0.5996 | 0.6361 | 0.6376 | 1.00 | lower test log loss, but within chance (t < 1.64) |
| calibration (Platt a -0.1686, b 1.0784) | **rejected** | 0.6000 | 0.5996 | 0.6330 | 0.6376 | 0.68 | lower test log loss, but within chance (t < 1.64) |

### nba:pts

Half-life 45 games, spread normal, hit-rate weight 0.35, adjustments venue, calibrated: false. Trained on 276, tested on 209.

| Idea | Kept | Train log loss | Without | Test log loss | Without | t | Why |
|---|---|---:|---:|---:|---:|---:|---|
| half-life 45, spread normal, hit-rate weight 0.35 | yes | 0.6521 | – | 0.6699 | – |  | lowest training log loss of the grid |
| adjustment: venue | yes | 0.6521 | 0.6547 | 0.6699 | 0.6747 | 1.83 | lower test log loss, pick by pick (t ≥ 1.64) |
| adjustment: opp | **rejected** | 0.6521 | 0.6519 | 0.6699 | 0.6672 | -0.89 | no lower test log loss |
| adjustment: min | **rejected** | 0.6519 | 0.6520 | 0.6672 | 0.6664 | -0.36 | no lower test log loss |
| adjustment: back to back (+4%) | **rejected** | 0.6466 | 0.6520 | 0.6644 | 0.6664 | 0.55 | lower test log loss, but within chance (t < 1.64) |
| calibration (Platt a 0.0491, b 1.2369) | **rejected** | 0.6479 | 0.6520 | 0.6701 | 0.6664 | -0.84 | no lower test log loss |

### nba:reb

Half-life 5 games, spread normal, hit-rate weight 0.2, adjustments rest (back to back -12%), calibrated: false. Trained on 237, tested on 188.

| Idea | Kept | Train log loss | Without | Test log loss | Without | t | Why |
|---|---|---:|---:|---:|---:|---:|---|
| half-life 5, spread normal, hit-rate weight 0.2 | yes | 0.6967 | – | 0.6806 | – |  | lowest training log loss of the grid |
| adjustment: venue | **rejected** | 0.6967 | 0.6989 | 0.6806 | 0.6740 | -1.58 | no lower test log loss |
| adjustment: opp | **rejected** | 0.6989 | 0.6965 | 0.6740 | 0.6756 | 0.35 | lower test log loss, but within chance (t < 1.64) |
| adjustment: min | **rejected** | 0.6965 | 0.6961 | 0.6756 | 0.6758 | 0.62 | lower test log loss, but within chance (t < 1.64) |
| adjustment: back to back (-12%) | yes | 0.6888 | 0.6961 | 0.6621 | 0.6758 | 1.82 | lower test log loss, pick by pick (t ≥ 1.64) |
| calibration (Platt a -0.2239, b 0.494) | **rejected** | 0.6895 | 0.6888 | 0.6647 | 0.6621 | -0.33 | no lower test log loss |

## Calibration (test days)

### ast

| Bucket | v1 n | v1 said | v1 won | v2 n | v2 said | v2 won |
|---|---:|---:|---:|---:|---:|---:|
| 10–20% | 2 | 17.3% | 0.0% | 4 | 15.2% | 0.0% |
| 20–30% | 12 | 25.2% | 16.7% | 15 | 26.1% | 13.3% |
| 30–40% | 23 | 35.3% | 21.7% | 25 | 35.7% | 36.0% |
| 40–50% | 42 | 46.0% | 47.6% | 37 | 45.2% | 43.2% |
| 50–60% | 35 | 54.3% | 34.3% | 31 | 55.0% | 38.7% |
| 60–70% | 21 | 63.7% | 66.7% | 21 | 64.4% | 57.1% |
| 70–80% | 4 | 72.4% | 25.0% | 6 | 74.2% | 50.0% |
| 80–90% | 2 | 83.2% | 50.0% | 2 | 83.3% | 50.0% |

### fg3m

| Bucket | v1 n | v1 said | v1 won | v2 n | v2 said | v2 won |
|---|---:|---:|---:|---:|---:|---:|
| 10–20% | 8 | 17.6% | 12.5% | 11 | 15.4% | 18.2% |
| 20–30% | 19 | 27.0% | 31.6% | 21 | 26.4% | 28.6% |
| 30–40% | 28 | 35.1% | 46.4% | 18 | 35.1% | 38.9% |
| 40–50% | 33 | 45.5% | 54.5% | 31 | 44.5% | 58.1% |
| 50–60% | 24 | 55.4% | 62.5% | 28 | 55.5% | 64.3% |
| 60–70% | 24 | 63.5% | 62.5% | 26 | 63.0% | 61.5% |
| 70–80% | 17 | 74.2% | 70.6% | 18 | 74.6% | 66.7% |
| 80–90% | 4 | 82.8% | 75.0% | 4 | 86.1% | 100.0% |

### pts

| Bucket | v1 n | v1 said | v1 won | v2 n | v2 said | v2 won |
|---|---:|---:|---:|---:|---:|---:|
| 20–30% | 5 | 27.1% | 60.0% | 15 | 26.9% | 33.3% |
| 30–40% | 27 | 35.4% | 25.9% | 28 | 34.7% | 25.0% |
| 40–50% | 60 | 44.7% | 48.3% | 67 | 45.2% | 53.7% |
| 50–60% | 68 | 54.3% | 61.8% | 48 | 55.6% | 68.8% |
| 60–70% | 41 | 63.2% | 63.4% | 40 | 64.4% | 57.5% |
| 70–80% | 8 | 72.7% | 62.5% | 9 | 73.3% | 77.8% |
| 80–90% | 0 | – | – | 2 | 81.3% | 50.0% |

### reb

| Bucket | v1 n | v1 said | v1 won | v2 n | v2 said | v2 won |
|---|---:|---:|---:|---:|---:|---:|
| 20–30% | 0 | – | – | 5 | 27.6% | 20.0% |
| 30–40% | 28 | 36.2% | 39.3% | 26 | 36.3% | 30.8% |
| 40–50% | 66 | 45.1% | 43.9% | 69 | 44.9% | 43.5% |
| 50–60% | 66 | 55.0% | 54.5% | 58 | 54.6% | 62.1% |
| 60–70% | 23 | 63.4% | 60.9% | 22 | 63.6% | 54.5% |
| 70–80% | 4 | 75.8% | 100.0% | 8 | 73.9% | 87.5% |
| 80–90% | 1 | 81.1% | 0.0% | 0 | – | – |

## Raw edge on one day’s board

Busiest fixture day (2026-12-28), 20 priced picks, read by edge.js propPick:

| | Mean raw edge | Positive | Negative |
|---|---:|---:|---:|
| Before (side flipped toward the market) | 11.35 | 20 | 0 |
| After (the model's own side) | -0.85 | 9 | 11 |

## What this can and cannot show

A test window of a few hundred props per family can show a log-loss difference of a few hundredths; it cannot rank two settings that differ by less than about 0.01. The real ledger has about 76 graded props in all, which is too few to fit anything per family: run this on rebuilt game logs and every posted line (the replay scores every past line, not only published picks) before turning v2 on.
