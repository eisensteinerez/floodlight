# Model against market, held out, and the closing line

> **In short.** On held-out games the closing market beats our model alone in every sport tested (soccer, NBA, college
> basketball), on both log loss and Brier, and backing the model's lean at the no-vig closing price loses in every
> gap bucket. That is why the site's shown chance leans on the market (the fitted NBA and college stacks, soccer's 60/40
> blend). Against the **opening** line the picture is better: in soccer the market moved toward the model's side
> 56% of the time (778 toward, 612 against) and 61% when the model disagreed by 10+ points; in college basketball 53%
> (1,228 toward, 1,080 against). In the NBA it moved away more often (44.5%). So the soccer and college models carry some
> early information the market later prices in, but not enough to beat the close. On our own published props the market
> also scored better (Brier 0.237 against 0.248 on 75 picks) and the close moved our way on 10 of 25. Nothing in this
> report is fitted, and nothing was switched on.


Held out: the newest 40% of each sport by date, with the live model (soccer low-score correction on, college poll prior on). Market: the no-vig closing moneyline. Lower log loss and Brier are better. Units are 1 unit a game at the no-vig closing price, so they leave out the bookmaker's margin: a real price is worse.

## 1. Scores

| Sport | Games | Model log loss | Market log loss | Model Brier | Market Brier | Better |
|---|---:|---:|---:|---:|---:|---|
| Soccer (top five leagues) | 1596 | 1.0174 | 0.9799 | 0.6088 | 0.5834 | market |
| NBA | 616 | 0.5837 | 0.5336 | 0.3974 | 0.3589 | market |
| Men's college basketball | 2860 | 0.5842 | 0.5162 | 0.3991 | 0.3528 | market |

## 2. Where the model and the closing market disagree

The side the model rates furthest above the closing market, by that gap.

### Soccer (top five leagues)

| Gap | Games | Won | Hit rate (95% range) | Model said | Market said | Units | ROI |
|---|---:|---:|---|---:|---:|---:|---:|
| 0–2 pts | 178 | 58 | 32.6% (26.1%–39.8%) | 34.0% | 32.7% | −4.7 | −2.6% |
| 2–5 pts | 460 | 140 | 30.4% (26.4%–34.8%) | 37.0% | 33.6% | −81.1 | −17.6% |
| 5–10 pts | 481 | 163 | 33.9% (29.8%–38.2%) | 42.2% | 35.0% | −42.9 | −8.9% |
| 10+ pts | 477 | 161 | 33.8% (29.7%–38.1%) | 51.5% | 35.5% | −12.2 | −2.6% |

### NBA

| Gap | Games | Won | Hit rate (95% range) | Model said | Market said | Units | ROI |
|---|---:|---:|---|---:|---:|---:|---:|
| 0–2 pts | 91 | 39 | 42.9% (33.2%–53.1%) | 50.3% | 49.5% | −25.1 | −27.6% |
| 2–5 pts | 121 | 56 | 46.3% (37.6%–55.1%) | 46.6% | 43.0% | −1.6 | −1.3% |
| 5–10 pts | 148 | 57 | 38.5% (31.1%–46.5%) | 48.4% | 41.1% | −15.7 | −10.6% |
| 10+ pts | 256 | 84 | 32.8% (27.4%–38.8%) | 53.0% | 35.9% | −55.8 | −21.8% |

### Men's college basketball

| Gap | Games | Won | Hit rate (95% range) | Model said | Market said | Units | ROI |
|---|---:|---:|---|---:|---:|---:|---:|
| 0–2 pts | 423 | 182 | 43.0% (38.4%–47.8%) | 47.1% | 46.0% | −68.5 | −16.2% |
| 2–5 pts | 575 | 271 | 47.1% (43.1%–51.2%) | 49.9% | 46.4% | −58.7 | −10.2% |
| 5–10 pts | 678 | 295 | 43.5% (39.8%–47.3%) | 49.5% | 42.2% | −40.5 | −6.0% |
| 10+ pts | 1184 | 423 | 35.7% (33.0%–38.5%) | 55.4% | 34.4% | −143.0 | −12.1% |

## 3. Beating the closing line

The side the model preferred against the opening moneyline, and whether the market moved toward it by the close (a move of 0.5 points of chance or more; smaller is "flat"). Beat rate = toward ÷ (toward + against).

| Sport | Gap at open | Games | Toward us | Against | Flat | Beat rate | Average move (pts) |
|---|---|---:|---:|---:|---:|---:|---:|
| Soccer (top five leagues) | all | 1596 | 778 | 612 | 206 | 56.0% | +0.4 |
| Soccer (top five leagues) | 0–2 pts | 185 | 99 | 61 | 25 | 61.9% | +0.7 |
| Soccer (top five leagues) | 2–5 pts | 498 | 229 | 198 | 71 | 53.6% | +0.2 |
| Soccer (top five leagues) | 5–10 pts | 495 | 229 | 212 | 54 | 51.9% | +0.1 |
| Soccer (top five leagues) | 10+ pts | 418 | 221 | 141 | 56 | 61.0% | +1.0 |
| NBA | all | 616 | 249 | 310 | 57 | 44.5% | −0.0 |
| NBA | 0–2 pts | 106 | 48 | 47 | 11 | 50.5% | −0.6 |
| NBA | 2–5 pts | 141 | 59 | 73 | 9 | 44.7% | −0.3 |
| NBA | 5–10 pts | 154 | 55 | 81 | 18 | 40.4% | −0.6 |
| NBA | 10+ pts | 215 | 87 | 109 | 19 | 44.4% | +0.8 |
| Men's college basketball | all | 2756 | 1228 | 1080 | 448 | 53.2% | +0.1 |
| Men's college basketball | 0–2 pts | 381 | 161 | 157 | 63 | 50.6% | +0.0 |
| Men's college basketball | 2–5 pts | 563 | 256 | 218 | 89 | 54.0% | +0.1 |
| Men's college basketball | 5–10 pts | 704 | 324 | 271 | 109 | 54.5% | +0.2 |
| Men's college basketball | 10+ pts | 1108 | 487 | 434 | 187 | 52.9% | +0.2 |

Games with an opening line: Soccer (top five leagues) 1596 of 1596; NBA 616 of 616; Men's college basketball 2756 of 2860.

## 4. Our published picks: model against market, and the closing line

From the live record (record.py and propbook.py, as read on 8 December 2026). Every pick was published before its game, so all of it is out of sample. Only picks that saved both our chance and the market's are compared, and only picks with a later reading before the lock have a closing-line verdict.

| Group | Graded | Both chances saved | Model Brier | Market Brier | Model log loss | Market log loss | Beat the close |
|---|---:|---:|---:|---:|---:|---:|---:|
| All picks | 133 | 75 | 0.248 | 0.237 | 0.694 | 0.669 | 10 of 25 (40%) |
| Match forecasts | 58 | 0 | – | – | – | – | – |
| Player props | 75 | 75 | 0.248 | 0.237 | 0.694 | 0.669 | 10 of 25 (40%) |
| NHL | 38 | 38 | 0.250 | 0.231 | 0.705 | 0.655 | 3 of 10 (30%) |
| NFL | 37 | 6 | 0.254 | 0.243 | 0.700 | 0.678 | – |
| NBA | 31 | 31 | 0.244 | 0.245 | 0.681 | 0.683 | 7 of 15 (47%) |
| College football | 27 | 0 | – | – | – | – | – |

None of the 58 graded match forecasts saved a market chance, so they cannot be compared with the market on the live record yet; picks published from now on store it (PR 112). The sample is small throughout: read these as a first look.

## Data

ESPN scoreboards and game summaries (the site's own source), fetched by `.github/workflows/model-market.yml` on
8 December 2026 (PR 134): soccer 4,159 games in the top five leagues (1,733 with closing and opening moneylines), NBA
1,575 games (1,314 with both), men's college basketball 8,311 games (6,157 with both). Run with
`node tools/model_vs_market.mjs --dir history --out reports`.
