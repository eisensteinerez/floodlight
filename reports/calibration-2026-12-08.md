# Calibration layer: before and after

Data: record.json and props.json. 133 graded picks (hits and misses; push, void and not graded left out, as on the site).
Each group trains on its older 60% and is judged on its newer 40%. A map is kept only when those held-out picks get a
lower log loss AND a lower or equal Brier score AND no worse calibration error than the raw chances.

Calibration moves the stated chance only; it never changes the side, so the hit rate, units, ROI at the saved price
and closing-line value (CLV: the market's closing chance minus its chance when we picked, in points) are the same
before and after.

| Group | Picks | Held out | Said | Won | Units, ROI at saved price | CLV | Log loss (held out) | Brier | Calibration error | Kept |
|---|---:|---:|---:|---:|---|---|---|---|---|---|
| all | 133 | 54 | 71.2% | 63.2% | -6.5u, -8.6% (75) | -0.3 pts (75) | 0.534 → same | 0.179 → same | 0.088 → same | — |
| prop | 75 | 30 | 70.9% | 57.3% | -6.5u, -8.6% (75) | -0.3 pts (75) | – → same | – → same | – → same | — |
| game | 58 | 24 | 71.6% | 70.7% | no price or market saved | – | – → same | – → same | – → same | — |
| prop:nhl | 38 | 16 | 75.6% | 57.9% | -6.0u, -15.8% (38) | -0.1 pts (38) | – → same | – → same | – → same | — |
| prop:nba | 31 | 13 | 64.8% | 58.1% | -0.1u, -0.4% (31) | -0.7 pts (31) | – → same | – → same | – → same | — |
| game:nfl | 31 | 13 | 67.3% | 61.3% | no price or market saved | – | – → same | – → same | – → same | — |
| game:fbs | 27 | 11 | 76.6% | 81.5% | no price or market saved | – | – → same | – → same | – → same | — |
| prop:nhl:ppp | 13 | 6 | 79.6% | 76.9% | 1.1u, 8.7% (13) | -0.3 pts (13) | – → same | – → same | – → same | — |
| prop:nhl:goals | 11 | 5 | 77.1% | 54.5% | -2.6u, -24.0% (11) | 0.0 pts (11) | – → same | – → same | – → same | — |
| prop:nhl:ast | 7 | 3 | 71.5% | 42.9% | -2.4u, -34.1% (7) | 0.2 pts (7) | – → same | – → same | – → same | — |
| prop:nba:stl | 7 | 3 | 67.6% | 57.1% | -0.6u, -9.2% (7) | -4.6 pts (7) | – → same | – → same | – → same | — |
| prop:nba:3pm | 6 | 3 | 65.9% | 66.7% | 0.9u, 14.9% (6) | -0.2 pts (6) | – → same | – → same | – → same | — |
| prop:nfl | 6 | 3 | 72.8% | 50.0% | -0.3u, -5.2% (6) | 0.0 pts (6) | – → same | – → same | – → same | — |
| prop:nba:ast | 5 | 2 | 58.7% | 20.0% | -3.3u, -66.3% (5) | 2.4 pts (5) | – → same | – → same | – → same | — |
| prop:nhl:pts | 5 | 2 | 71.7% | 40.0% | -1.8u, -36.4% (5) | 0.2 pts (5) | – → same | – → same | – → same | — |
| prop:nba:reb | 5 | 2 | 56.1% | 60.0% | 0.6u, 11.6% (5) | 0.1 pts (5) | – → same | – → same | – → same | — |
| prop:nba:blk | 4 | 2 | 81.5% | 75.0% | 0.3u, 8.6% (4) | 0.0 pts (4) | – → same | – → same | – → same | — |
| prop:nba:pra | 2 | 1 | 60.8% | 100.0% | 2.0u, 98.8% (2) | -0.4 pts (2) | – → same | – → same | – → same | — |
| prop:nba:pts | 2 | 1 | 59.4% | 50.0% | 0.0u, 1.6% (2) | -0.1 pts (2) | – → same | – → same | – → same | — |
| prop:nhl:sog | 2 | 1 | 65.7% | 50.0% | -0.3u, -15.4% (2) | -0.2 pts (2) | – → same | – → same | – → same | — |
| prop:nfl:rec | 2 | 1 | 70.8% | 50.0% | -0.3u, -15.4% (2) | 0.1 pts (2) | – → same | – → same | – → same | — |
| prop:nfl:ryd | 2 | 1 | 77.6% | 50.0% | -0.0u, -1.4% (2) | 0.0 pts (2) | – → same | – → same | – → same | — |
| prop:nfl:rryd | 1 | 1 | 80.4% | 100.0% | 1.0u, 102.4% (1) | 0.0 pts (1) | – → same | – → same | – → same | — |
| prop:nfl:rlng | 1 | 1 | 59.5% | 0.0% | -1.0u, -100.0% (1) | 0.0 pts (1) | – → same | – → same | – → same | — |

Kept: none. Every chance stays as it is.

## Every group in detail

### all

no method beat the raw chances on the held-out picks.

| Method | Held-out log loss | Brier | Calibration error | Mean said | Won |
|---|---:|---:|---:|---:|---:|
| none | 0.5339 | 0.1794 | 0.0881 | 72.1% | 74.1% |
| temperature | 0.5837 | 0.1977 | 0.1324 | 60.8% | 74.1% |
| platt | 0.5868 | 0.2015 | 0.1506 | 59.0% | 74.1% |
| shrink | 0.5840 | 0.1972 | 0.1199 | 62.1% | 74.1% |
| isotonic | needs 200 training picks | | | | |

### prop

too few graded picks (45 to fit, 30 to check; needs 60 and 30).

| Method | Held-out log loss | Brier | Calibration error | Mean said | Won |
|---|---:|---:|---:|---:|---:|


### game

too few graded picks (34 to fit, 24 to check; needs 60 and 30).

| Method | Held-out log loss | Brier | Calibration error | Mean said | Won |
|---|---:|---:|---:|---:|---:|


### prop:nhl

too few graded picks (22 to fit, 16 to check; needs 60 and 30).

| Method | Held-out log loss | Brier | Calibration error | Mean said | Won |
|---|---:|---:|---:|---:|---:|


### prop:nba

too few graded picks (18 to fit, 13 to check; needs 60 and 30).

| Method | Held-out log loss | Brier | Calibration error | Mean said | Won |
|---|---:|---:|---:|---:|---:|


### game:nfl

too few graded picks (18 to fit, 13 to check; needs 60 and 30).

| Method | Held-out log loss | Brier | Calibration error | Mean said | Won |
|---|---:|---:|---:|---:|---:|


### game:fbs

too few graded picks (16 to fit, 11 to check; needs 60 and 30).

| Method | Held-out log loss | Brier | Calibration error | Mean said | Won |
|---|---:|---:|---:|---:|---:|


### prop:nhl:ppp

too few graded picks (7 to fit, 6 to check; needs 60 and 30).

| Method | Held-out log loss | Brier | Calibration error | Mean said | Won |
|---|---:|---:|---:|---:|---:|


### prop:nhl:goals

too few graded picks (6 to fit, 5 to check; needs 60 and 30).

| Method | Held-out log loss | Brier | Calibration error | Mean said | Won |
|---|---:|---:|---:|---:|---:|


### prop:nhl:ast

too few graded picks (4 to fit, 3 to check; needs 60 and 30).

| Method | Held-out log loss | Brier | Calibration error | Mean said | Won |
|---|---:|---:|---:|---:|---:|


### prop:nba:stl

too few graded picks (4 to fit, 3 to check; needs 60 and 30).

| Method | Held-out log loss | Brier | Calibration error | Mean said | Won |
|---|---:|---:|---:|---:|---:|


### prop:nba:3pm

too few graded picks (3 to fit, 3 to check; needs 60 and 30).

| Method | Held-out log loss | Brier | Calibration error | Mean said | Won |
|---|---:|---:|---:|---:|---:|


### prop:nfl

too few graded picks (3 to fit, 3 to check; needs 60 and 30).

| Method | Held-out log loss | Brier | Calibration error | Mean said | Won |
|---|---:|---:|---:|---:|---:|


### prop:nba:ast

too few graded picks (3 to fit, 2 to check; needs 60 and 30).

| Method | Held-out log loss | Brier | Calibration error | Mean said | Won |
|---|---:|---:|---:|---:|---:|


### prop:nhl:pts

too few graded picks (3 to fit, 2 to check; needs 60 and 30).

| Method | Held-out log loss | Brier | Calibration error | Mean said | Won |
|---|---:|---:|---:|---:|---:|


### prop:nba:reb

too few graded picks (3 to fit, 2 to check; needs 60 and 30).

| Method | Held-out log loss | Brier | Calibration error | Mean said | Won |
|---|---:|---:|---:|---:|---:|


### prop:nba:blk

too few graded picks (2 to fit, 2 to check; needs 60 and 30).

| Method | Held-out log loss | Brier | Calibration error | Mean said | Won |
|---|---:|---:|---:|---:|---:|


### prop:nba:pra

too few graded picks (1 to fit, 1 to check; needs 60 and 30).

| Method | Held-out log loss | Brier | Calibration error | Mean said | Won |
|---|---:|---:|---:|---:|---:|


### prop:nba:pts

too few graded picks (1 to fit, 1 to check; needs 60 and 30).

| Method | Held-out log loss | Brier | Calibration error | Mean said | Won |
|---|---:|---:|---:|---:|---:|


### prop:nhl:sog

too few graded picks (1 to fit, 1 to check; needs 60 and 30).

| Method | Held-out log loss | Brier | Calibration error | Mean said | Won |
|---|---:|---:|---:|---:|---:|


### prop:nfl:rec

too few graded picks (1 to fit, 1 to check; needs 60 and 30).

| Method | Held-out log loss | Brier | Calibration error | Mean said | Won |
|---|---:|---:|---:|---:|---:|


### prop:nfl:ryd

too few graded picks (1 to fit, 1 to check; needs 60 and 30).

| Method | Held-out log loss | Brier | Calibration error | Mean said | Won |
|---|---:|---:|---:|---:|---:|


### prop:nfl:rryd

too few graded picks (0 to fit, 1 to check; needs 60 and 30).

| Method | Held-out log loss | Brier | Calibration error | Mean said | Won |
|---|---:|---:|---:|---:|---:|


### prop:nfl:rlng

too few graded picks (0 to fit, 1 to check; needs 60 and 30).

| Method | Held-out log loss | Brier | Calibration error | Mean said | Won |
|---|---:|---:|---:|---:|---:|

