# Calibration layer: before and after (SYNTHETIC)

> [!warning] Synthetic data
> Made-up ledger (tests/fixtures/calibration), built to be over-confident on purpose. It tests the fitting tool. It says nothing about the real model, and nothing from it is saved to model/params/calibration.json.

Data: SYNTHETIC ledger, tests/fixtures/calibration/synthetic-ledger.json. 700 graded picks (hits and misses; push, void and not graded left out, as on the site).
Each group trains on its older 60% and is judged on its newer 40%. A map is kept only when those held-out picks get a
lower log loss AND a lower or equal Brier score AND no worse calibration error than the raw chances.

Calibration moves the stated chance only; it never changes the side, so the hit rate, units, ROI at the saved price
and closing-line value (CLV: the market's closing chance minus its chance when we picked, in points) are the same
before and after.

| Group | Picks | Held out | Said | Won | Units, ROI at saved price | CLV | Log loss (held out) | Brier | Calibration error | Kept |
|---|---:|---:|---:|---:|---|---|---|---|---|---|
| all | 700 | 280 | 71.4% | 65.4% | 95.8u, 22.1% (433) | 0.0 pts (700) | 0.623 → 0.613 | 0.215 → 0.212 | 0.083 → 0.028 | shrink |
| prop | 433 | 174 | 71.4% | 64.0% | 95.8u, 22.1% (433) | 0.1 pts (433) | 0.648 → 0.631 | 0.223 → 0.220 | 0.079 → 0.073 | shrink |
| prop:nba | 273 | 110 | 72.0% | 65.2% | 66.8u, 24.5% (273) | 0.1 pts (273) | 0.651 → 0.625 | 0.227 → 0.217 | 0.113 → 0.056 | shrink |
| game | 267 | 107 | 71.5% | 67.8% | no price saved | -0.0 pts (267) | 0.592 → same | 0.202 → same | 0.078 → same | — |
| prop:nhl:sog | 160 | 64 | 70.3% | 61.9% | 29.0u, 18.1% (160) | -0.0 pts (160) | 0.676 → 0.653 | 0.232 → 0.230 | 0.081 → 0.060 | temperature |
| prop:nhl | 160 | 64 | 70.3% | 61.9% | 29.0u, 18.1% (160) | -0.0 pts (160) | 0.676 → 0.653 | 0.232 → 0.230 | 0.081 → 0.060 | temperature |
| prop:nba:reb | 141 | 57 | 73.8% | 64.5% | 32.7u, 23.2% (141) | 0.1 pts (141) | 0.607 → same | 0.209 → same | 0.079 → same | — |
| game:nfl | 139 | 56 | 71.3% | 65.5% | no price saved | 0.0 pts (139) | 0.576 → same | 0.195 → same | 0.063 → same | — |
| prop:nba:pts | 132 | 53 | 70.2% | 65.9% | 34.1u, 25.8% (132) | 0.2 pts (132) | 0.664 → 0.623 | 0.231 → 0.216 | 0.175 → 0.066 | shrink |
| game:soccer | 128 | 52 | 71.8% | 70.3% | no price saved | -0.0 pts (128) | 0.592 → same | 0.200 → same | 0.134 → same | — |

Kept: all (shrink), prop (shrink), prop:nba (shrink), prop:nhl:sog (temperature), prop:nhl (temperature), prop:nba:pts (shrink).

## Every group in detail

### all

shrink beat the raw chances on 280 held-out picks.

| Method | Held-out log loss | Brier | Calibration error | Mean said | Won |
|---|---:|---:|---:|---:|---:|
| none | 0.6231 | 0.2150 | 0.0832 | 71.2% | 68.9% |
| temperature | 0.6211 | 0.2153 | 0.0688 | 62.1% | 68.9% |
| platt | 0.6189 | 0.2142 | 0.0616 | 62.8% | 68.9% |
| shrink (kept) | 0.6134 | 0.2115 | 0.0277 | 66.2% | 68.9% |
| isotonic | 0.6432 | 0.2245 | 0.0627 | 62.7% | 68.9% |

![all reliability, before and after](calibration-synthetic-2026-12-08-all.svg)

| Range | n | Said before | Said after | Won |
|---|---:|---:|---:|---:|
| 50–60% | 69 | 54.3% | 59.8% | 66.7% |
| 60–70% | 56 | 65.5% | 64.0% | 57.1% |
| 70–80% | 67 | 75.1% | 67.7% | 68.7% |
| 80–90% | 84 | 84.6% | 71.3% | 78.6% |
| 90–100% | 4 | 92.7% | 74.4% | 75.0% |

### prop

shrink beat the raw chances on 174 held-out picks.

| Method | Held-out log loss | Brier | Calibration error | Mean said | Won |
|---|---:|---:|---:|---:|---:|
| none | 0.6480 | 0.2231 | 0.0791 | 70.5% | 67.8% |
| temperature | 0.6426 | 0.2250 | 0.0952 | 58.9% | 67.8% |
| platt | 0.6357 | 0.2217 | 0.0794 | 60.7% | 67.8% |
| shrink (kept) | 0.6311 | 0.2195 | 0.0732 | 62.8% | 67.8% |
| isotonic | 0.6475 | 0.2272 | 0.0988 | 59.3% | 67.8% |

![prop reliability, before and after](calibration-synthetic-2026-12-08-prop.svg)

| Range | n | Said before | Said after | Won |
|---|---:|---:|---:|---:|
| 50–60% | 45 | 54.4% | 60.3% | 64.4% |
| 60–70% | 35 | 65.2% | 62.0% | 60.0% |
| 70–80% | 44 | 74.9% | 63.4% | 70.5% |
| 80–90% | 48 | 84.6% | 64.9% | 75.0% |
| 90–100% | 2 | 93.7% | 66.2% | 50.0% |

### prop:nba

shrink beat the raw chances on 110 held-out picks.

| Method | Held-out log loss | Brier | Calibration error | Mean said | Won |
|---|---:|---:|---:|---:|---:|
| none | 0.6512 | 0.2270 | 0.1128 | 70.8% | 69.1% |
| temperature | 0.6444 | 0.2261 | 0.1037 | 58.7% | 69.1% |
| platt | 0.6309 | 0.2194 | 0.0748 | 61.6% | 69.1% |
| shrink (kept) | 0.6253 | 0.2167 | 0.0561 | 63.5% | 69.1% |
| isotonic | needs 200 training picks | | | | |

![prop:nba reliability, before and after](calibration-synthetic-2026-12-08-prop-nba.svg)

| Range | n | Said before | Said after | Won |
|---|---:|---:|---:|---:|
| 50–60% | 29 | 54.6% | 61.7% | 72.4% |
| 60–70% | 19 | 65.3% | 62.9% | 57.9% |
| 70–80% | 28 | 74.9% | 63.9% | 67.9% |
| 80–90% | 33 | 84.1% | 64.9% | 72.7% |
| 90–100% | 1 | 91.3% | 65.7% | 100.0% |

### game

no method beat the raw chances on the held-out picks.

| Method | Held-out log loss | Brier | Calibration error | Mean said | Won |
|---|---:|---:|---:|---:|---:|
| none | 0.5922 | 0.2017 | 0.0782 | 72.3% | 71.0% |
| temperature | 0.5880 | 0.2006 | 0.0948 | 69.2% | 71.0% |
| platt | 0.5974 | 0.2049 | 0.0477 | 67.6% | 71.0% |
| shrink | 0.5901 | 0.2011 | 0.0814 | 72.0% | 71.0% |
| isotonic | needs 200 training picks | | | | |

### prop:nhl:sog

temperature beat the raw chances on 64 held-out picks.

| Method | Held-out log loss | Brier | Calibration error | Mean said | Won |
|---|---:|---:|---:|---:|---:|
| none | 0.6760 | 0.2321 | 0.0813 | 69.1% | 60.9% |
| temperature (kept) | 0.6533 | 0.2295 | 0.0598 | 60.1% | 60.9% |
| platt | 0.6533 | 0.2295 | 0.0959 | 61.3% | 60.9% |
| shrink | 0.6592 | 0.2334 | 0.0534 | 64.0% | 60.9% |
| isotonic | needs 200 training picks | | | | |

![prop:nhl:sog reliability, before and after](calibration-synthetic-2026-12-08-prop-nhl-sog.svg)

| Range | n | Said before | Said after | Won |
|---|---:|---:|---:|---:|
| 50–60% | 18 | 54.3% | 52.0% | 50.0% |
| 60–70% | 16 | 64.8% | 57.2% | 56.3% |
| 70–80% | 15 | 74.4% | 62.3% | 66.7% |
| 80–90% | 14 | 85.3% | 69.7% | 78.6% |
| 90–100% | 1 | 96.1% | 81.8% | 0.0% |

### prop:nhl

temperature beat the raw chances on 64 held-out picks.

| Method | Held-out log loss | Brier | Calibration error | Mean said | Won |
|---|---:|---:|---:|---:|---:|
| none | 0.6760 | 0.2321 | 0.0813 | 69.1% | 60.9% |
| temperature (kept) | 0.6533 | 0.2295 | 0.0598 | 60.1% | 60.9% |
| platt | 0.6533 | 0.2295 | 0.0959 | 61.3% | 60.9% |
| shrink | 0.6592 | 0.2334 | 0.0534 | 64.0% | 60.9% |
| isotonic | needs 200 training picks | | | | |

![prop:nhl reliability, before and after](calibration-synthetic-2026-12-08-prop-nhl.svg)

| Range | n | Said before | Said after | Won |
|---|---:|---:|---:|---:|
| 50–60% | 18 | 54.3% | 52.0% | 50.0% |
| 60–70% | 16 | 64.8% | 57.2% | 56.3% |
| 70–80% | 15 | 74.4% | 62.3% | 66.7% |
| 80–90% | 14 | 85.3% | 69.7% | 78.6% |
| 90–100% | 1 | 96.1% | 81.8% | 0.0% |

### prop:nba:reb

no method beat the raw chances on the held-out picks.

| Method | Held-out log loss | Brier | Calibration error | Mean said | Won |
|---|---:|---:|---:|---:|---:|
| none | 0.6068 | 0.2091 | 0.0794 | 70.5% | 71.9% |
| temperature | 0.6515 | 0.2293 | 0.1684 | 55.1% | 71.9% |
| platt | 0.6340 | 0.2207 | 0.1401 | 57.9% | 71.9% |
| shrink | 0.6270 | 0.2173 | 0.1241 | 59.5% | 71.9% |
| isotonic | needs 200 training picks | | | | |

### game:nfl

no method beat the raw chances on the held-out picks.

| Method | Held-out log loss | Brier | Calibration error | Mean said | Won |
|---|---:|---:|---:|---:|---:|
| none | 0.5765 | 0.1953 | 0.0634 | 71.6% | 71.4% |
| temperature | 0.5838 | 0.1983 | 0.0631 | 65.1% | 71.4% |
| platt | 0.5929 | 0.2031 | 0.0893 | 62.9% | 71.4% |
| shrink | 0.5764 | 0.1952 | 0.0846 | 68.6% | 71.4% |
| isotonic | needs 200 training picks | | | | |

### prop:nba:pts

shrink beat the raw chances on 53 held-out picks.

| Method | Held-out log loss | Brier | Calibration error | Mean said | Won |
|---|---:|---:|---:|---:|---:|
| none | 0.6643 | 0.2308 | 0.1754 | 71.7% | 69.8% |
| temperature | 0.6381 | 0.2232 | 0.1344 | 64.2% | 69.8% |
| platt | 0.6375 | 0.2227 | 0.1117 | 65.2% | 69.8% |
| shrink (kept) | 0.6232 | 0.2158 | 0.0659 | 67.0% | 69.8% |
| isotonic | needs 200 training picks | | | | |

![prop:nba:pts reliability, before and after](calibration-synthetic-2026-12-08-prop-nba-pts.svg)

| Range | n | Said before | Said after | Won |
|---|---:|---:|---:|---:|
| 50–60% | 16 | 53.9% | 59.1% | 75.0% |
| 60–70% | 5 | 65.9% | 64.4% | 40.0% |
| 70–80% | 11 | 74.9% | 68.4% | 81.8% |
| 80–90% | 21 | 85.0% | 72.8% | 66.7% |

### game:soccer

no method beat the raw chances on the held-out picks.

| Method | Held-out log loss | Brier | Calibration error | Mean said | Won |
|---|---:|---:|---:|---:|---:|
| none | 0.5923 | 0.2005 | 0.1339 | 73.2% | 73.1% |
| temperature | 0.5928 | 0.2006 | 0.1344 | 73.3% | 73.1% |
| platt | 0.6028 | 0.2047 | 0.1401 | 71.9% | 73.1% |
| shrink | 0.5923 | 0.2005 | 0.1339 | 73.2% | 73.1% |
| isotonic | needs 200 training picks | | | | |
