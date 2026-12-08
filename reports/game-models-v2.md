# Game models v2 (Prompt 8)

> [!summary] In plain words
> The real game record cannot say whether any change is better yet. None of the 58 graded game picks saved the model's
> own chance or the market's chance (the market was dropped by a bug that PR 99 fixed; the model-alone chance is saved
> only from PR 95 on), so "model only", "market only" and a new blend cannot be scored against them. Every change
> below is therefore built and tested for correctness, and stays **off**: the shown chance on every page and every
> graded forecast is unchanged. What is live is display only: each prediction now shows the model's chance, the
> market's chance and the gap between them separately.

## Real graded game picks (58, forecaster.py, 24 November to 8 December)

| League | Picks | Won | Said (mean) | Log loss (shown) | Brier (shown) | Market only | Model only | New blend |
|---|---:|---:|---:|---:|---:|---|---|---|
| NFL | 31 | 19 (61%) | 67.3% | 0.658 | 0.233 | not saved | not saved | not testable |
| College football (FBS) | 27 | 22 (81%) | 76.6% | 0.461 | 0.149 | not saved | not saved | not testable |
| All | 58 | 41 (71%) | 71.6% | 0.566 | 0.194 | not saved | not saved | not testable |

Calibration of the shown chance (all 58):

| We said | Picks | Mean said | Won |
|---|---:|---:|---:|
| 50–59% | 12 | 53% | 58% |
| 60–69% | 15 | 65% | 60% |
| 70–79% | 12 | 75% | 75% |
| 80–89% | 15 | 85% | 80% |
| 90%+ | 4 | 94% | 100% |

`node tools/fit_stack.mjs --record record.json` used 0 rows: 58 with no model-alone chance saved. Every new game pick from now on saves both, so this
table fills in as games are graded; re-run it then.

## The combination step (model/blend.js, blend.py)

Every hand-set market blend (soccer 60/40, basketball 70/30 then ESPN 20%, football 55/25/20, hockey 65/35, baseball
60/40, tennis 65/35) now goes through one function. A logistic stack on logit(model) and logit(market) (and ESPN where
present) is fitted per league by `tools/fit_stack.mjs` and used only when held-out games show lower log loss AND
lower or equal Brier AND no worse calibration error than the hand-set weights, from 150 training games. Otherwise
the hand-set weights run unchanged (`blend: 'default'`). `model/params/stack.json` ships empty.

The tool on the synthetic NBA fixture (it tests the tool, not the model):

> [!warning] Synthetic data: the made-up NBA fixture (tests/fixtures/backtest). It tests the tool, not the model.

Held-out games (the newer 40%). Each cell is log loss / Brier.

| League | Games | Held out | Market only | Model only | Hand-set blend (old) | Fitted stack (new) | Used | "Model vs market" threshold |
|---|---:|---:|---|---|---|---|---|---|
| nba | 592 | 237 | 0.552 / 0.185 | 0.576 / 0.195 | 0.555 / 0.186 | 0.553 / 0.186 | hand-set | none |

- nba: the stack did not beat the hand-set weights on the held-out games (b = -0.000, 0.262, 0.749; hand-set market share 0.70).

## "Model vs market"

Each prediction panel (soccer, NBA and the other basketball leagues, NFL and college football, hockey, baseball) now
shows the picked side's numbers apart: **Model 58% · Market 54% · Gap +4**. For a server forecast the numbers are the
forecast's own. The "Model vs market" / "In line with the market" tag appears only with a threshold that the held-out
games confirmed (the model's chance beat the market's on games with at least that gap); none is confirmed, so no tag
shows. An untested threshold would be a claim the data has not made.

## Sport changes (behind `fl.flag.modelV2`: localStorage `fl.flag.modelV2 = 1` or `?modelV2=1`)

| Sport | Change | Status |
|---|---|---|
| Soccer | Dixon-Coles low-score correction in the page's main grid, the same rho (−0.08) as forecaster.py, which the graded forecasts already use (`tests/test_game_models.py` checks the two grids agree) | off; page only (the server already does this) |
| NFL, college football | League average from the table (points per team-game, from 20 team-games) instead of 23; injuries weighed by position, the starting quarterback by league (6 NFL, 6.5 college, 5.5 UFL), the server's exact rules (parity-tested) | off; page only (the server already does this) |
| College basketball | The AP-rank bonus becomes a rating prior worth 8 games (k / (k + games)) instead of a straight-line fade at 30 games | off |
| All | ESPN's FPI / predictor enters the fitted stack as a feature when one is fitted | waits for data |

Not built, because the data is not on the prediction path today (Open issues, no new feed added):

- Soccer: xG ratings (xG is loaded per match in the match centre, not per team per season), time-decayed ratings and
  promoted-team carry-over (needs each team's match-by-match results), absences by contribution beyond the existing
  lineup-value share.
- Basketball: possessions and pace, rest days and back-to-backs, minutes and usage of players out.
- Football: efficiency measures (EPA, success rate).
- Hockey: starting goalie and special teams (loaded on the NHL stats page, not by the prediction).
- Baseball: park factors, bullpen rest. Starter quality already blends FIP with ERA (`bsSpRA9`).

## Rejected or not shipped, with the reason

| Idea | Why |
|---|---|
| Fitted stack (any league) | No real game pick has both chances saved; on the synthetic NBA fixture the stack lowered log loss but not Brier and calibration error, so the rule kept the hand-set weights |
| "Model vs market" threshold | Nothing to confirm it on |
| Turning v2 on | Not testable on real games yet; on by flag only |

## Versions

With the flag on, picks carry `soccer-page-2`, `football-page-2` or `basketball-page-2`. The graded server forecasts
keep `soccer-server-1` and `football-server-1`: their numbers did not change (the blend and the injury rules were
moved into shared functions, parity-tested). Pinned characterization cases (`tests/model_pins.json`, 27 cases):
unchanged, no number moved.
