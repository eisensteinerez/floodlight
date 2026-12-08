# Props sharpness: the props meter on real box scores

The meter the site runs today (props-meter-1) replayed walk-forward on real box scores: each player-game is judged
only from the player's earlier games. No source the site reads keeps past posted prop lines, so every game is judged at a
**reference line**: the player's median over their previous 10 games, rounded down to the half and plus a half. It is
known before the game and sits where a book would open, but it is **not a posted line**. The side is the one the meter
prefers. Held out: the newest 40% by date. A calibration map is kept only when the held-out log loss AND Brier are
lower and the calibration error is no worse. Gap = chance said minus share that won (positive: too confident).

| Set | Player-games | Held out | Said | Won | Gap (pts) | Log loss raw → map | Brier raw → map | Map kept |
|---|---:|---:|---:|---:|---:|---|---|---|
| prop:nba:pts | 22866 | 9147 | 57.9% | 57.7% | +0.2 | 0.6744 → same | 0.2408 → same | none |
| prop:mlb:pk | 6409 | 2564 | 59.5% | 62.2% | −2.7 | 0.6530 → 0.6512 | 0.2305 → 0.2296 | isotonic |
| prop:soccer:shots | 70254 | 28102 | 68.4% | 65.8% | +2.5 | 0.6008 → 0.5948 | 0.2096 → 0.2081 | isotonic |
| prop:soccer:sot | 70254 | 28102 | 78.2% | 77.6% | +0.6 | 0.4836 → 0.4815 | 0.1574 → 0.1572 | isotonic |


## prop:nba:pts

no method beat the raw chances on the held-out picks.

| Line | n | Said | Won | Gap (pts) |
|---|---:|---:|---:|---:|
| 0.5 | 8 | 67.3% | 62.5% | +4.8 |
| 1.5 | 14 | 66.3% | 57.1% | +9.1 |
| 2.5-4.5 | 664 | 59.0% | 56.9% | +2.1 |
| 5.5-9.5 | 3179 | 57.7% | 56.5% | +1.2 |
| 10.5-19.5 | 4103 | 57.9% | 58.4% | −0.6 |
| 20.5-29.5 | 1104 | 57.7% | 58.4% | −0.7 |
| 30.5+ | 75 | 59.1% | 69.3% | −10.3 |

| Role | n | Said | Won | Gap (pts) |
|---|---:|---:|---:|---:|
| 24-32 min | 3863 | 57.9% | 58.5% | −0.6 |
| 32+ min | 1505 | 57.5% | 55.8% | +1.7 |
| under 24 min | 3779 | 58.0% | 57.8% | +0.3 |

| Side | n | Said | Won | Gap (pts) |
|---|---:|---:|---:|---:|
| over | 4397 | 57.6% | 53.6% | +4.0 |
| under | 4750 | 58.2% | 61.6% | −3.4 |

| Method | Log loss | Brier | ECE |
|---|---:|---:|---:|
| none | 0.6744 | 0.2408 | 0.0023 |
| temperature | 0.6749 | 0.2410 | 0.0127 |
| platt | 0.6749 | 0.2410 | 0.0149 |
| shrink | 0.6744 | 0.2408 | 0.0026 |
| isotonic | 0.6755 | 0.2413 | 0.0172 |

## prop:mlb:pk

isotonic beat the raw chances on 2564 held-out picks.

| Line | n | Said | Won | Gap (pts) |
|---|---:|---:|---:|---:|
| 1.5 | 12 | 60.2% | 58.3% | +1.9 |
| 2.5-4.5 | 1206 | 57.6% | 59.1% | −1.6 |
| 5.5-9.5 | 1345 | 61.2% | 64.9% | −3.7 |
| 10.5-19.5 | 1 | 77.5% | 100.0% | −22.5 |

| Role | n | Said | Won | Gap (pts) |
|---|---:|---:|---:|---:|
| 20-24 batters | 1764 | 59.5% | 62.1% | −2.6 |
| 24+ batters | 640 | 59.5% | 63.3% | −3.7 |
| under 20 batters | 160 | 59.5% | 58.8% | +0.7 |

| Side | n | Said | Won | Gap (pts) |
|---|---:|---:|---:|---:|
| over | 688 | 56.6% | 60.9% | −4.3 |
| under | 1876 | 60.6% | 62.6% | −2.1 |

| Method | Log loss | Brier | ECE |
|---|---:|---:|---:|
| none | 0.6530 | 0.2305 | 0.0267 |
| temperature | 0.6516 | 0.2298 | 0.0128 |
| platt | 0.6515 | 0.2298 | 0.0101 |
| shrink | 0.6531 | 0.2305 | 0.0260 |
| isotonic (kept) | 0.6512 | 0.2296 | 0.0072 |

## prop:soccer:shots

isotonic beat the raw chances on 28102 held-out picks.

| Line | n | Said | Won | Gap (pts) |
|---|---:|---:|---:|---:|
| 0.5 | 16428 | 68.6% | 66.8% | +1.8 |
| 1.5 | 8231 | 68.1% | 64.4% | +3.6 |
| 2.5-4.5 | 3405 | 67.8% | 64.4% | +3.5 |
| 5.5-9.5 | 38 | 67.0% | 68.4% | −1.5 |

| Role | n | Said | Won | Gap (pts) |
|---|---:|---:|---:|---:|
| regular starter | 19143 | 70.0% | 69.5% | +0.5 |
| rotation | 8959 | 64.9% | 57.9% | +7.0 |

| Side | n | Said | Won | Gap (pts) |
|---|---:|---:|---:|---:|
| over | 3576 | 56.1% | 65.3% | −9.2 |
| under | 24526 | 70.1% | 65.9% | +4.3 |

| Method | Log loss | Brier | ECE |
|---|---:|---:|---:|
| none | 0.6008 | 0.2096 | 0.0352 |
| temperature | 0.6000 | 0.2091 | 0.0272 |
| platt | 0.5993 | 0.2089 | 0.0271 |
| shrink | 0.6008 | 0.2096 | 0.0352 |
| isotonic (kept) | 0.5948 | 0.2081 | 0.0101 |

## prop:soccer:sot

isotonic beat the raw chances on 28102 held-out picks.

| Line | n | Said | Won | Gap (pts) |
|---|---:|---:|---:|---:|
| 0.5 | 25267 | 78.4% | 77.7% | +0.8 |
| 1.5 | 2720 | 76.3% | 77.2% | −1.0 |
| 2.5-4.5 | 115 | 75.6% | 75.7% | −0.0 |

| Role | n | Said | Won | Gap (pts) |
|---|---:|---:|---:|---:|
| regular starter | 19143 | 79.3% | 80.6% | −1.3 |
| rotation | 8959 | 75.8% | 71.2% | +4.6 |

| Side | n | Said | Won | Gap (pts) |
|---|---:|---:|---:|---:|
| over | 791 | 54.4% | 56.9% | −2.5 |
| under | 27311 | 78.9% | 78.2% | +0.7 |

| Method | Log loss | Brier | ECE |
|---|---:|---:|---:|
| none | 0.4836 | 0.1574 | 0.0142 |
| temperature | 0.4837 | 0.1575 | 0.0144 |
| platt | 0.4838 | 0.1575 | 0.0147 |
| shrink | 0.4836 | 0.1574 | 0.0142 |
| isotonic (kept) | 0.4815 | 0.1572 | 0.0113 |

## Data

Fetched by `.github/workflows/props-history.yml` on 8 December 2026 (PR 123): MLB 4933 finished games, 1111 pitchers,
42168 pitcher-games; NBA 1575 finished games, 654 players, 34227 player-games; soccer 4159 finished matches in five
leagues, 4121 players, 129179 player-games. The Kalshi probe lists player-prop series, but the sampled series had no
settled markets with lines, so posted-line history was not available; the reference line above is used instead.
