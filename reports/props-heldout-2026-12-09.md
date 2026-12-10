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
| prop:nba:reb | 22866 | 9147 | 59.4% | 61.1% | −1.7 | 0.6557 → 0.6551 | 0.2318 → 0.2316 | temperature |
| prop:nba:ast | 22866 | 9147 | 61.2% | 61.8% | −0.6 | 0.6527 → 0.6525 | 0.2304 → 0.2303 | platt |
| prop:nba:3pm | 22866 | 9147 | 65.7% | 67.3% | −1.7 | 0.5949 → 0.5931 | 0.2063 → 0.2060 | isotonic |
| prop:nba:stl | 22866 | 9147 | 65.1% | 66.8% | −1.7 | 0.6149 → 0.6142 | 0.2126 → 0.2124 | isotonic |
| prop:nba:blk | 22866 | 9147 | 71.3% | 73.6% | −2.3 | 0.5548 → 0.5534 | 0.1858 → 0.1852 | platt |
| prop:nhl:goals | 51345 | 20538 | 81.3% | 84.5% | −3.2 | 0.4112 → 0.4075 | 0.1261 → 0.1248 | isotonic |
| prop:nhl:ast | 51345 | 20538 | 75.4% | 76.7% | −1.3 | 0.5242 → 0.5224 | 0.1716 → 0.1711 | isotonic |
| prop:nhl:pts | 51345 | 20538 | 70.5% | 71.2% | −0.7 | 0.5785 → 0.5778 | 0.1960 → 0.1958 | shrink |
| prop:nhl:sog | 51345 | 20538 | 62.9% | 64.7% | −1.8 | 0.6343 → 0.6336 | 0.2218 → 0.2214 | isotonic |


## Last-10 hit rates, raw and shrunk

The board ranks by the last-10 hit rate. Shrunk = (hits + k·m) / (games + k), with m the side's base rate for the stat
and k fitted on the older 60%. Scored on the held-out 40% (log loss; lower is better). "Under 0.5": held-out games
where the meter took the under at a 0.5 line; "10 of 10": those where the player had cleared it in all of the last 10.

| Set | k | m over | m under | Raw L10 | Shrunk L10 | Meter | Under 0.5: n | said | won | 10 of 10: n | won | shrunk says |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| prop:nba:pts | 100 | 56.1% | 60.0% | 0.6931 | 0.6786 | 0.6744 | 0 | – | – | 0 | – | – |
| prop:mlb:pk | 40 | 58.4% | 62.1% | 0.6977 | 0.6636 | 0.6530 | 0 | – | – | 0 | – | – |
| prop:soccer:shots | 8 | 60.7% | 67.1% | 0.7067 | 0.6244 | 0.6008 | 13805 | 70.9% | 67.0% | 2958 | 95.6% | 85.4% |
| prop:soccer:sot | 8 | 54.2% | 79.6% | 0.7288 | 0.5023 | 0.4836 | 24486 | 79.2% | 78.3% | 6810 | 91.7% | 90.9% |
| prop:nba:reb | 100 | 56.2% | 60.9% | 0.6890 | 0.6659 | 0.6557 | 3 | 51.9% | 33.3% | 0 | – | – |
| prop:nba:ast | 40 | 56.7% | 63.0% | 0.6985 | 0.6606 | 0.6527 | 255 | 59.5% | 57.6% | 1 | 0.0% | 70.4% |
| prop:nba:3pm | 5 | 57.0% | 69.9% | 0.6679 | 0.6124 | 0.5949 | 1881 | 75.9% | 78.8% | 717 | 97.1% | 90.0% |
| prop:nba:stl | 16 | 54.9% | 67.5% | 0.7082 | 0.6255 | 0.6149 | 3003 | 61.1% | 60.1% | 47 | 70.2% | 80.0% |
| prop:nba:blk | 16 | 53.4% | 74.2% | 0.7125 | 0.5643 | 0.5548 | 6655 | 72.5% | 73.8% | 639 | 84.0% | 84.1% |
| prop:nhl:goals | 12 | 39.8% | 84.6% | 0.6719 | 0.4164 | 0.4112 | 20217 | 81.3% | 84.4% | 5830 | 91.7% | 91.6% |
| prop:nhl:ast | 20 | 48.0% | 77.4% | 0.7543 | 0.5311 | 0.5242 | 18609 | 75.4% | 76.5% | 2168 | 83.1% | 84.9% |
| prop:nhl:pts | 16 | 53.5% | 72.8% | 0.7251 | 0.5883 | 0.5785 | 15004 | 70.4% | 70.4% | 916 | 80.5% | 83.3% |
| prop:nhl:sog | 30 | 58.3% | 65.8% | 0.6958 | 0.6463 | 0.6343 | 1306 | 56.5% | 49.1% | 2 | 0.0% | 74.3% |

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

## prop:nba:reb

temperature beat the raw chances on 9147 held-out picks.

| Line | n | Said | Won | Gap (pts) |
|---|---:|---:|---:|---:|
| 0.5 | 46 | 64.9% | 69.6% | −4.7 |
| 1.5 | 617 | 58.2% | 58.0% | +0.2 |
| 2.5-4.5 | 5152 | 59.2% | 60.1% | −0.9 |
| 5.5-9.5 | 2969 | 59.8% | 63.4% | −3.6 |
| 10.5-19.5 | 363 | 60.3% | 61.7% | −1.4 |

| Role | n | Said | Won | Gap (pts) |
|---|---:|---:|---:|---:|
| 24-32 min | 3863 | 59.4% | 61.1% | −1.7 |
| 32+ min | 1505 | 59.7% | 63.9% | −4.2 |
| under 24 min | 3779 | 59.3% | 60.1% | −0.8 |

| Side | n | Said | Won | Gap (pts) |
|---|---:|---:|---:|---:|
| over | 3123 | 57.0% | 55.5% | +1.5 |
| under | 6024 | 60.7% | 64.1% | −3.4 |

| Method | Log loss | Brier | ECE |
|---|---:|---:|---:|
| none | 0.6557 | 0.2318 | 0.0175 |
| temperature (kept) | 0.6551 | 0.2316 | 0.0113 |
| platt | 0.6552 | 0.2316 | 0.0150 |
| shrink | 0.6557 | 0.2318 | 0.0175 |
| isotonic | 0.6560 | 0.2320 | 0.0163 |

## prop:nba:ast

platt beat the raw chances on 9147 held-out picks.

| Line | n | Said | Won | Gap (pts) |
|---|---:|---:|---:|---:|
| 0.5 | 676 | 59.6% | 61.1% | −1.5 |
| 1.5 | 2659 | 61.0% | 61.1% | −0.1 |
| 2.5-4.5 | 4416 | 61.8% | 62.2% | −0.4 |
| 5.5-9.5 | 1337 | 60.4% | 61.9% | −1.6 |
| 10.5-19.5 | 59 | 66.4% | 78.0% | −11.6 |

| Role | n | Said | Won | Gap (pts) |
|---|---:|---:|---:|---:|
| 24-32 min | 3863 | 60.8% | 61.4% | −0.6 |
| 32+ min | 1505 | 59.6% | 60.5% | −0.9 |
| under 24 min | 3779 | 62.3% | 62.8% | −0.6 |

| Side | n | Said | Won | Gap (pts) |
|---|---:|---:|---:|---:|
| over | 2571 | 57.1% | 55.7% | +1.4 |
| under | 6576 | 62.8% | 64.2% | −1.4 |

| Method | Log loss | Brier | ECE |
|---|---:|---:|---:|
| none | 0.6527 | 0.2304 | 0.0083 |
| temperature | 0.6527 | 0.2304 | 0.0083 |
| platt (kept) | 0.6525 | 0.2303 | 0.0042 |
| shrink | 0.6526 | 0.2303 | 0.0074 |
| isotonic | 0.6527 | 0.2304 | 0.0030 |

## prop:nba:3pm

isotonic beat the raw chances on 9147 held-out picks.

| Line | n | Said | Won | Gap (pts) |
|---|---:|---:|---:|---:|
| 0.5 | 2706 | 70.7% | 72.9% | −2.2 |
| 1.5 | 3607 | 62.4% | 63.0% | −0.6 |
| 2.5-4.5 | 2810 | 65.0% | 67.5% | −2.4 |
| 5.5-9.5 | 24 | 72.5% | 83.3% | −10.8 |

| Role | n | Said | Won | Gap (pts) |
|---|---:|---:|---:|---:|
| 24-32 min | 3863 | 64.8% | 66.6% | −1.8 |
| 32+ min | 1505 | 63.7% | 64.5% | −0.8 |
| under 24 min | 3779 | 67.3% | 69.2% | −1.8 |

| Side | n | Said | Won | Gap (pts) |
|---|---:|---:|---:|---:|
| over | 1703 | 57.2% | 56.4% | +0.9 |
| under | 7444 | 67.6% | 69.8% | −2.2 |

| Method | Log loss | Brier | ECE |
|---|---:|---:|---:|
| none | 0.5949 | 0.2063 | 0.0184 |
| temperature | 0.5942 | 0.2062 | 0.0140 |
| platt | 0.5942 | 0.2062 | 0.0138 |
| shrink | 0.5949 | 0.2063 | 0.0184 |
| isotonic (kept) | 0.5931 | 0.2060 | 0.0108 |

## prop:nba:stl

isotonic beat the raw chances on 9147 held-out picks.

| Line | n | Said | Won | Gap (pts) |
|---|---:|---:|---:|---:|
| 0.5 | 4468 | 59.3% | 58.5% | +0.8 |
| 1.5 | 4194 | 70.3% | 74.0% | −3.7 |
| 2.5-4.5 | 485 | 74.0% | 81.2% | −7.2 |

| Role | n | Said | Won | Gap (pts) |
|---|---:|---:|---:|---:|
| 24-32 min | 3863 | 65.0% | 66.4% | −1.4 |
| 32+ min | 1505 | 64.3% | 67.2% | −2.9 |
| under 24 min | 3779 | 65.6% | 67.1% | −1.5 |

| Side | n | Said | Won | Gap (pts) |
|---|---:|---:|---:|---:|
| over | 1563 | 55.5% | 54.7% | +0.8 |
| under | 7584 | 67.1% | 69.3% | −2.2 |

| Method | Log loss | Brier | ECE |
|---|---:|---:|---:|
| none | 0.6149 | 0.2126 | 0.0208 |
| temperature | 0.6145 | 0.2124 | 0.0169 |
| platt | 0.6144 | 0.2123 | 0.0162 |
| shrink | 0.6148 | 0.2126 | 0.0218 |
| isotonic (kept) | 0.6142 | 0.2124 | 0.0120 |

## prop:nba:blk

platt beat the raw chances on 9147 held-out picks.

| Line | n | Said | Won | Gap (pts) |
|---|---:|---:|---:|---:|
| 0.5 | 7241 | 71.2% | 72.5% | −1.3 |
| 1.5 | 1720 | 71.7% | 77.6% | −5.9 |
| 2.5-4.5 | 186 | 70.4% | 76.3% | −5.9 |

| Role | n | Said | Won | Gap (pts) |
|---|---:|---:|---:|---:|
| 24-32 min | 3863 | 70.6% | 72.2% | −1.7 |
| 32+ min | 1505 | 68.3% | 70.4% | −2.2 |
| under 24 min | 3779 | 73.2% | 76.1% | −2.9 |

| Side | n | Said | Won | Gap (pts) |
|---|---:|---:|---:|---:|
| over | 653 | 56.1% | 56.7% | −0.5 |
| under | 8494 | 72.4% | 74.9% | −2.4 |

| Method | Log loss | Brier | ECE |
|---|---:|---:|---:|
| none | 0.5548 | 0.1858 | 0.0246 |
| temperature | 0.5546 | 0.1857 | 0.0230 |
| platt (kept) | 0.5534 | 0.1852 | 0.0079 |
| shrink | 0.5541 | 0.1855 | 0.0217 |
| isotonic | 0.5535 | 0.1853 | 0.0118 |

## prop:nhl:goals

isotonic beat the raw chances on 20538 held-out picks.

| Line | n | Said | Won | Gap (pts) |
|---|---:|---:|---:|---:|
| 0.5 | 20247 | 81.2% | 84.3% | −3.1 |
| 1.5 | 291 | 85.3% | 92.1% | −6.8 |

| Role | n | Said | Won | Gap (pts) |
|---|---:|---:|---:|---:|
| 14-18 min | 7513 | 80.2% | 83.3% | −3.1 |
| 18+ min | 8131 | 79.7% | 82.6% | −3.0 |
| under 14 min | 4894 | 85.8% | 89.3% | −3.5 |

| Side | n | Said | Won | Gap (pts) |
|---|---:|---:|---:|---:|
| over | 30 | 51.5% | 40.0% | +11.5 |
| under | 20508 | 81.3% | 84.5% | −3.2 |

| Method | Log loss | Brier | ECE |
|---|---:|---:|---:|
| none | 0.4112 | 0.1261 | 0.0316 |
| temperature | 0.4086 | 0.1252 | 0.0143 |
| platt | 0.4075 | 0.1248 | 0.0054 |
| shrink | 0.4105 | 0.1253 | 0.0240 |
| isotonic (kept) | 0.4075 | 0.1248 | 0.0035 |

## prop:nhl:ast

isotonic beat the raw chances on 20538 held-out picks.

| Line | n | Said | Won | Gap (pts) |
|---|---:|---:|---:|---:|
| 0.5 | 18997 | 75.0% | 76.0% | −1.0 |
| 1.5 | 1526 | 80.8% | 86.0% | −5.2 |
| 2.5-4.5 | 15 | 77.1% | 80.0% | −2.9 |

| Role | n | Said | Won | Gap (pts) |
|---|---:|---:|---:|---:|
| 14-18 min | 7513 | 75.6% | 77.3% | −1.7 |
| 18+ min | 8131 | 70.9% | 71.2% | −0.3 |
| under 14 min | 4894 | 82.5% | 84.9% | −2.4 |

| Side | n | Said | Won | Gap (pts) |
|---|---:|---:|---:|---:|
| over | 388 | 53.9% | 50.8% | +3.1 |
| under | 20150 | 75.8% | 77.2% | −1.4 |

| Method | Log loss | Brier | ECE |
|---|---:|---:|---:|
| none | 0.5242 | 0.1716 | 0.0226 |
| temperature | 0.5242 | 0.1715 | 0.0216 |
| platt | 0.5231 | 0.1713 | 0.0129 |
| shrink | 0.5227 | 0.1711 | 0.0145 |
| isotonic (kept) | 0.5224 | 0.1711 | 0.0075 |

## prop:nhl:pts

shrink beat the raw chances on 20538 held-out picks.

| Line | n | Said | Won | Gap (pts) |
|---|---:|---:|---:|---:|
| 0.5 | 16238 | 69.3% | 69.2% | +0.1 |
| 1.5 | 4156 | 75.3% | 78.7% | −3.4 |
| 2.5-4.5 | 144 | 78.8% | 88.2% | −9.4 |

| Role | n | Said | Won | Gap (pts) |
|---|---:|---:|---:|---:|
| 14-18 min | 7513 | 69.3% | 69.9% | −0.6 |
| 18+ min | 8131 | 68.9% | 69.3% | −0.4 |
| under 14 min | 4894 | 75.3% | 76.5% | −1.2 |

| Side | n | Said | Won | Gap (pts) |
|---|---:|---:|---:|---:|
| over | 1266 | 55.0% | 54.4% | +0.6 |
| under | 19272 | 71.6% | 72.3% | −0.8 |

| Method | Log loss | Brier | ECE |
|---|---:|---:|---:|
| none | 0.5785 | 0.1960 | 0.0145 |
| temperature | 0.5785 | 0.1959 | 0.0125 |
| platt | 0.5781 | 0.1959 | 0.0093 |
| shrink (kept) | 0.5778 | 0.1958 | 0.0094 |
| isotonic | 0.5779 | 0.1959 | 0.0080 |

## prop:nhl:sog

isotonic beat the raw chances on 20538 held-out picks.

| Line | n | Said | Won | Gap (pts) |
|---|---:|---:|---:|---:|
| 0.5 | 3365 | 57.6% | 57.9% | −0.3 |
| 1.5 | 10609 | 63.3% | 64.5% | −1.2 |
| 2.5-4.5 | 6537 | 64.9% | 68.3% | −3.3 |
| 5.5-9.5 | 27 | 76.8% | 96.3% | −19.5 |

| Role | n | Said | Won | Gap (pts) |
|---|---:|---:|---:|---:|
| 14-18 min | 7513 | 62.7% | 63.9% | −1.2 |
| 18+ min | 8131 | 62.5% | 65.1% | −2.6 |
| under 14 min | 4894 | 63.9% | 65.2% | −1.3 |

| Side | n | Said | Won | Gap (pts) |
|---|---:|---:|---:|---:|
| over | 4285 | 56.8% | 59.3% | −2.5 |
| under | 16253 | 64.5% | 66.1% | −1.6 |

| Method | Log loss | Brier | ECE |
|---|---:|---:|---:|
| none | 0.6343 | 0.2218 | 0.0177 |
| temperature | 0.6340 | 0.2216 | 0.0153 |
| platt | 0.6337 | 0.2215 | 0.0081 |
| shrink | 0.6343 | 0.2218 | 0.0169 |
| isotonic (kept) | 0.6336 | 0.2214 | 0.0048 |
