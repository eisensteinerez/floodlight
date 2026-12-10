# Floodlight model package

The probability math the site runs. Every file here is pure: inputs in, numbers out, no page, no stored state. The
page files (`soccer.js`, `basketball.js`, ...) are thin adapters: they read tables, odds and lineups from the page,
call these functions, and get the same numbers as before (pinned in `tests/model_pins.json` and
`tests/predict_pins.json`).

Each file works in the browser (`window.flModel.<sport>`, the `model` bundle, after `core.js`) and in Node
(`require('./model/<sport>.js')`), so the backtest (`tools/backtest.mjs`) runs the same code the pages run.

## Which model is the source of truth

| Picks | Graded? | Source of truth | Notes |
|---|---|---|---|
| Match forecasts: soccer, NFL and college football (and NBA/WNBA on request from Discord) | Yes, `record.json` | **`forecaster.py` on the server** (`model_soccer`, `model_football`) | `record.py` locks the last forecast before kick-off. The page shows the server's forecast whenever it has one (`forecast.js` `fcApplySoccer`, `fcApplyFootball`). |
| Player props | Yes, `propbook.json` | **`model/props.js`** (the meter) | The Predictions page sends the meter's chance with its version; `propbook.py` locks it. |
| Page predictions for every other game (basketball, baseball, hockey, tennis, UFC, boxing, and soccer/football without a server forecast) | No | `model/<sport>.js` | Shown on the page only. |

The page's soccer and football models are **not** the same as `forecaster.py`'s. They differ on purpose and were left
alone, because Prompt 6 may not change any published number:

| | Page (`model/soccer.js`) | Server (`forecaster.py model_soccer`) |
|---|---|---|
| Shrinkage | 4 games of league average | 5 games |
| Home / away | ×1.10 / ×0.92 on expected goals | ×1.12 / ×0.88 on the league mean |
| Venue split | no | 40% home/away split when both have 2+ games |
| Form | ±8% to the side's own goals | +12% own, −5% the opponent's |
| Lineups | strength from the starting XI's value | the same idea, ×0.78–1.03 and +15% leak |
| Head-to-head | no | ±4% |
| Score grid | plain Poisson (Dixon-Coles only in the scoreline panel) | Dixon-Coles, rho −0.08 |
| Market blend | 60% Kalshi | 60% the sportsbook in ESPN's pickcenter |

| | Page (`model/football.js`) | Server (`model_football`) |
|---|---|---|
| Strength | points for/against, 2 games of 23 ppg | net points over (gp + 2) × 0.6 |
| Form | none | 0.12 × the last five margins |
| Injuries | 0.35 points a player out (up to 6) | by position, quarterback by league value |
| Blend | 55% market, 25% ESPN FPI, 20% model | the same weights, on margins and chances |

What is tested for parity: the shared primitives (normal curve, Poisson, American odds, margin removal) agree between
`forecaster.py` and `model/base.js` (`tests/test_model_parity.py`). Bringing the two game models together is a model
change, so it belongs to the game-models prompt (Prompt 8) and must go through the backtest first.

## Versions

Every model has a `VERSION`, saved with each locked pick (`modelInfo.model_version`):

| File | Version | Server equivalent |
|---|---|---|
| `base.js` | `base-1` | |
| `blend.js` | `blend-1` (the combination step; each result carries `blend: 'fitted'` or `'default'`) | `blend.py` |
| `calibrate.js` | `cal-1` (added to a pick's version as `+cal-1` when a fitted map moved its chance) | `calibration.py` |
| `props.js` | `props-meter-1` (`judge`); `props-meter-2` (`judge2`, behind `fl.flag.propsV2`) | |
| `soccer.js` | `soccer-page-2` (low-score correction on since the held-out backtest; the cup and recent-results fallbacks behind `fl.flag.modelV2`) | `soccer-server-1` (`forecaster.MODEL_VERSION`) |
| `football.js` | `football-page-1`; `football-page-2` behind `fl.flag.modelV2` (positional injuries can't be tested on past games) | `football-server-1` |
| `basketball.js` | `basketball-page-1`; `basketball-page-2` for college (the poll prior, on since the held-out backtest) | `basketball-server-1` (Discord requests only) |
| `baseball.js` | `baseball-page-1` | |
| `hockey.js` | `hockey-page-1` | |
| `tennis.js` | `tennis-page-1` | |
| `fight.js` | `fight-page-1` | |

Change the version whenever a change moves a published number.

## What each locked pick saves (Prompt 6)

`modelInfo` on each new prop and match pick, beside the receipt and never inside it (old receipts keep their
fingerprint; `tests/test_model_ledger.py`): `model_version`, `model_prob` (the model on its own), `market_prob` (the
market's no-vig chance) with `market_provider` and `market_at`, `blended_prob` (the number shown) and
`close_market_prob` with `close_at` (the market's last chance before the start). Picks saved before Prompt 6 have no
`modelInfo`; nothing was backfilled.

**Ledger schema 2 (8 December 2026).** `modelInfo` also keeps the three chances for the graded side as they stood
when the pick was first published: `published_at`, `published_model_prob`, `published_market_prob`,
`published_blended_prob`, and `schema: 2`. A prop is published when it is first seen, so its published numbers equal
its first ones; a game pick's `model_prob` / `market_prob` / `blended_prob` are from the last forecast before kick-off
and `published_*` from the first. The record is kept as JSON (the cache file, and one row per file in the Neon
`floodlight_kv` table), so the migration is in code: `gradebook.migrate_model_info` runs when the server loads its
record and on every copy it merges in (GitHub's included), and `tools/migrate_ledger.py --game record.json --prop
props.json [--write]` migrates a saved file. It never estimates: a pick from before versioning gets every field
`None` and `missing: "before versioning"`; a schema-1 prop copies its own first numbers; a schema-1 game pick takes the
shown and market chances from its first reading when that reading picked the same side, and its model-alone chance at
publication stays `None` because it was never saved. Receipts are untouched (`tests/test_ledger_schema2.py`). On
the real ledger: 58 of 58 game picks and 76 of 76 props migrate, all receipts still verify, and all of them are
"before versioning".

## Inputs, formulas and every constant

"Source" says where a number comes from. Most were set by hand when the model was written and have no recorded
source: they say **TODO: fit**, which means the backtest should test them before anyone trusts them more.

### base.js

| Constant | Value | Source |
|---|---|---|
| `phiAS` coefficients | 0.2316419, 0.3989423, 0.3193815, −0.3565638, 1.781478, −1.821256, 1.330274 | Abramowitz and Stegun 26.2.17 (error under 7.5e-8) |
| `EPS` (log-loss clip) | 1e-6 | the same as `tools/calibration_gap.py` |
| Calibration buckets | 10, equal width | Prompt 6 |
| Wilson z | 1.96 | 95% interval |

Distributions (`poisPmf`, `poisCdf`, `Phi`, `erf`) come from `core.js` (Abramowitz and Stegun 7.1.26 for erf).

### props.js (the meter)

Inputs: the player's games, newest first (`v`, `home`, `min`, `opp`), the line, the side, the stat, the next opponent
and venue. Output: the chance the side comes in, and the projection behind it.

Formula: (1) the hit rate with each game weighted 0.5^(age/10), plus a prior of 1.5 hits in 3; (2) the weighted mean
and spread, nudged for venue, opponent and minutes, turned into a chance with the normal curve, or a Poisson for low
whole-number counts; the two are blended by sample size and clamped.

| Constant | Value | Source |
|---|---|---|
| Recency half-life | 10 games | TODO: fit |
| Games used | newest 60 | TODO: fit |
| Minimum games | 3 (null below) | design |
| Prior | 1.5 hits in 3 games | TODO: fit |
| Venue weight | 0.35 of the home/away gap, needs 5+ games | TODO: fit |
| Opponent weight | 0.08 a game, up to 0.30, needs 2+ games | TODO: fit |
| Minutes weight | 0.5 of the change, when the last 5 differ 6%+ from the average, needs 10+ games | TODO: fit |
| "Worth mentioning" | 2% of the base | design (notes only) |
| Low-count rule | whole numbers, min ≥ 0, mean < 6, variance ≤ 1.6 × mean | TODO: fit |
| Hit-rate weight | 0.5 (20+ games), 0.42 (10+), 0.3 | TODO: fit |
| Clamp | 0.02 to 0.98 | design |
| Confidence | High: 20+ games and 10+ effective; Medium: 10+; Low | design |

### props.js v2 (`judge2`, Prompt 7, off unless `fl.flag.propsV2`)

Inputs: as v1, plus `sport`, `date` (the game's start, for back-to-backs) and `nextHome`. Output: every v1 field plus
`p_over`, `p_under`, `p_push` (they add to 1), `dist`, `r`, `interval` (95%, from the uncertainty in the average),
`drivers` (the 3 adjustments that moved `p` most, in points), `calibrated` and `version`. `p` is the side's chance when
it is not a push.

Formula: recency-weighted average and spread (half-life per family); the spread chosen from the player's own numbers
(`chooseDist`: whole numbers more spread than their average, negative binomial by the method of moments; less spread,
the normal curve read at whole numbers; average under 3, Poisson; other stats, normal), with the uncertainty in the
average added (one predictive reading; v1 counted the same games twice, once as a hit rate and once as a curve). The
hit rate is added back only with a fitted weight (`wEmp`). Adjustments are used only where the fitting kept them.
Calibration (Platt) last, only when fitted on 200+ outcomes. No sample-size shrink: that is the Supported edge's step.

| Constant | Value | Source |
|---|---|---|
| Per family: `halfLife`, `dist`, `wEmp`, `adj`, `rest`, `calib` | `model/params/props.json` | `tools/fit_props.mjs`; **fitted on the synthetic fixture only** |
| Defaults (a family with no fit) | half-life 10, `dist` auto, `wEmp` 0, all of venue/opponent/minutes on, rest off | v1's settings, minus the double count |
| Prior on the hit rate | 1.5 hits in 3 | v1 |
| `REST_CAP` | ±12% | design (a small capped function) |
| Paired test to keep an adjustment | t ≥ 1.64 on the test days | one-sided 95% |
| Calibration minimum | 200 training outcomes | Prompt 7 |
| Clamp | 0.02 to 0.98 | v1 |

### soccer.js (page)

Inputs: the two table rows (`gp`, `gf`, `ga`), every row with games, recent form letters, players out, lineup strength,
Kalshi's moneyline. Formula: expected goals = league mean × attack × opposing defence (each shrunk toward the mean) ×
home/away edge, then form, then lineups (or absentees), clamped; a Poisson grid; 60/40 market/model when priced.

| Constant (`C`) | Value | Source |
|---|---|---|
| `SHRINK` | 4 games | TODO: fit |
| `HOME_EDGE`, `AWAY_EDGE` | 1.10, 0.92 | TODO: fit (the server uses 1.12 / 0.88) |
| `MU_DEFAULT` | 1.35 goals | typical top-flight average; TODO: per league |
| `FORM_W` | 0.16 (±8%) | TODO: fit |
| `XI_CUT`, `XI_FLOOR`, `XI_CAP`, `XI_LEAK` | 0.3, 0.8, 1.03, 0.12 | TODO: fit |
| `OUT_EACH`, `OUT_MAX` | 1.5% a player, up to 5 | TODO: fit |
| `GOALS_MIN`, `GOALS_MAX`, `GRID` | 0.2, 4.5, 0–8 | design |
| `MARKET_W`, `MODEL_W` | 0.6, 0.4 | TODO: fit (the calibration-gap report suggests testing more market weight) |
| `STRONG`, `LEAN` | 0.60, 0.45 | design (labels only) |
| `DC_RHO` | −0.08 | Dixon and Coles (1997) range; TODO: fit |

### basketball.js (page)

Inputs: table rows (`gp`, `ppg`, `oppg`), the books (`pH`, `spread`, `total`), the league (`hca`, `sd`, `college`,
`total` from `BB_LEAGUES` in `basketball.js`), AP ranks, ESPN's chance. Formula: margin = shrunk average margins +
home court + a fading poll bonus; chance = normal curve over the league's sd; 70/30 market/model, then ESPN 20%.

| Constant (`C`) | Value | Source |
|---|---|---|
| `SHRINK_GP` | 6 games | TODO: fit |
| `POLL_PTS`, `POLL_FADE_GP` | 0.35 points a place, fades out by 30 games | TODO: fit |
| `MARKET_W`, `MODEL_W` | 0.7, 0.3 (chance, margin and total) | TODO: fit |
| `ESPN_W`, `REST_W` | 0.2, 0.8 | TODO: fit |
| `TOTAL_DEFAULT` | WNBA 162, NBA 228, other 160 | recent league scoring, set by hand |
| `STRONG`, `LEAN` | 0.72, 0.60 | design |
| League `hca` / `sd` | NBA 2.4 / 12.5, WNBA 2.2 / 11.5, CBB 3.2 / 11, WCBB 3.4 / 12.5, Europe 3 / 11–11.5, ... | `BB_LEAGUES` in `basketball.js`; TODO: fit |

### football.js (page)

Inputs: table rows (`w`, `l`, `t`, `pf`, `pa`) or the scoreboard records, the league (`hfa`, `sd`, `college` from
`FB_LEAGUES`), AP ranks, injury lists, Kalshi's moneyline, ESPN's game summary (sportsbook line, FPI).

| Constant (`C`) | Value | Source |
|---|---|---|
| `LEAGUE_AVG`, `SHRINK_GP` | 23 points, 2 games | TODO: per league (the server uses 22.5 NFL, 28 FBS) |
| `RECORD_PTS` | 20 points per unit of win rate | TODO: fit |
| `POLL_PTS` | 0.25 a place | TODO: fit |
| `OUT_PTS`, `OUT_MAX` | 0.35 a player, up to 6 | TODO: fit (the server weighs by position) |
| `TOTAL_MIN`, `TOTAL_MAX` | 24, 80 | design |
| `W_MARKET`, `W_FPI`, `W_MODEL` | 0.55, 0.25, 0.20 | the same weights as the server; TODO: fit |
| `EFF_SD` | 2.5 | TODO: fit |
| `OU_W`, `OU_MODEL_W` | 0.6, 0.4 | TODO: fit |
| `STRONG`, `LEAN` | 0.72, 0.58 | design |
| League `hfa` / `sd` | NFL 1.8 / 13.5, FBS and FCS 3 / 16, D2 and D3 3 / 17, UFL 2 / 14 | `FB_LEAGUES` in `football.js`; TODO: fit |

### baseball.js (page)

Inputs: table rows (`gp`, `rs`, `ra`), league runs a game (`bsLgRPG`, 4.5 when under 20 games), each starter's runs
allowed a nine (`bsSpRA9` in `baseball.js`: half ERA, half FIP + 3.1, × 1.08, shrunk 35 innings toward the league),
Kalshi, the books' chance and total.

| Constant (`C`) | Value | Source |
|---|---|---|
| `K` | 20 games | TODO: fit |
| `SP_W`, `TEAM_W` | 0.58, 0.42 | TODO: fit |
| `HFA`, `HFA_PLAYOFF` | ×1.03, ×1.02 | TODO: fit |
| `RUNS_MIN`, `RUNS_MAX` | 1.5, 12 | design |
| `PYTH` | 1.83 | the Pythagenport-style exponent commonly used for MLB |
| `MARKET_W`, `MODEL_W` | 0.6, 0.4 (chance and total) | TODO: fit |
| `SHARE` | 0.55 | design (splits the total so the score agrees with the pick) |
| `STRONG`, `LEAN` | 0.64, 0.555 | design |
| In `baseball.js`: FIP constant 3.1, runs-to-earned 1.08, 35 innings, league default 4.5 | | FIP constant is the usual league value; the rest TODO: fit |

### hockey.js (page)

| Constant (`C`) | Value | Source |
|---|---|---|
| `K` | 10 games | TODO: fit |
| `MU_MIN_GP` | 20 games before the league mean is used | design |
| `GOALS_MIN`, `GOALS_MAX`, `GRID` | 0.8, 6, 0–11 | design |
| `OT_HOME` | a regulation tie goes 52% home | TODO: fit |
| `MARKET_W`, `MODEL_W` | 0.65, 0.35 | TODO: fit |
| `TOTAL_MARKET_W`, `TOTAL_MODEL_W` | 0.6, 0.4 | TODO: fit |
| `STRONG`, `LEAN` | 0.65, 0.565 | design |
| League `mu` / `hia` | in `HK_LEAGUES` (`hockey.js`) | TODO: fit |

### tennis.js (page)

| Constant (`C`) | Value | Source |
|---|---|---|
| `RATING_BASE`, `RATING_PER_LN` | 2000, 110 | about 110 rating points per doubling of the rank; TODO: fit |
| `ELO_SCALE` | 400 | the Elo curve |
| `UNKNOWN_X` | an unranked player counts as 1.6 × the level's default rank | TODO: fit |
| `DEFAULT_RANK` | slam 120, ATP/WTA 110, Challenger 260, ITF 900/800, other 150, junior 900 | TODO: fit |
| `MODEL_W`, `MARKET_W` | 0.35, 0.65 | TODO: fit |
| `P_MIN`, `P_MAX` | 0.015, 0.985 | design |
| Best of 3 / 5 | s²(3 − 2s), s³(10 − 15s + 6s²) | exact, from a per-set chance |

### fight.js (UFC and boxing)

| Constant | Value | Source |
|---|---|---|
| UFC `WR_PTS` | 3.2 per unit of (shrunk) win rate | TODO: fit |
| UFC `EXP_FIGHTS`, `EXP_PTS` | full experience at 25 fights, worth 0.5 | TODO: fit |
| UFC `AGE_PTS`, `REACH_PTS` | 0.045 a year, 0.03 an inch | TODO: fit |
| UFC `ROUND_DECAY`, `ROUND_FIRST` | 0.62, 0.38 | TODO: fit |
| Boxing prior | 2 wins in 4 | TODO: fit |
| Boxing `KO_LIFT`, `KO_DEFAULT` | 0.18, 0.5 | TODO: fit |
| Boxing experience | up to 30 fights, / 150 | TODO: fit |
| Boxing `POWER` | 3 | TODO: fit |
| Boxing reach | 0.003 a cm, up to ±0.03 | TODO: fit |
| Boxing clamp | 0.08 to 0.92 | design |
| Boxing `STRONG`, `LEAN` | 0.70, 0.58 | design |

### Display labels in the page files

Confidence words outside the model files (for example tennis uses `PFX.confOf` in `predfilter.js`) are labels, not
model inputs.

## Game models v2 and the combination step (Prompt 8)

**Combination step (`blend.js`, `blend.py`).** Every game model ends by combining its own chance with the market's
(and ESPN's where the page has it). The old hand-set weights stay the default. A fitted logistic stack on
`logit(model)`, `logit(market)`, `logit(espn)` replaces them for a league and input set only when it beat the hand-set
weights on the newer 40% of graded games (lower log loss, Brier no worse), from at least 150 training games.

| | |
|---|---|
| Fitting | `node tools/fit_stack.mjs --record record.json [--write]` (`--synthetic` to exercise the code) |
| Saved in | `model/params/stack.json`: shipped empty, so every pick uses the hand-set weights (`blend: 'default'`) |
| Why empty | `record.json` holds 58 graded game picks and none saved the model-alone chance and the market separately before Prompt 6, so there is nothing to fit or test yet (`reports/game-models-v2.md`) |
| Gap tag | the verdict card shows `Model X% · Market Y% · Gap ±Z`; a "Model vs market" or "In line with the market" tag appears only when a gap threshold was confirmed on held-out picks (`stack.json gap`), so none shows today |

**Sport changes, all behind `fl.flag.modelV2`** (`localStorage['fl.flag.modelV2'] = '1'` or `?modelV2=1`). With the
flag off every published number is unchanged (`tests/ui_dec8/p6_model`, `p3_parity`).

| Sport | v2 change | Why it waits |
|---|---|---|
| Soccer | Dixon-Coles low-score correction (rho −0.08) in the page model, as the server already does. A cup with no table of its own uses the one league table both teams play in, if the page has loaded it and each has 3+ games (`sharedTable`); teams from different leagues are never combined and no league average is used, so such a match still says not enough data. With no usable table at all (failed, a side missing, or a cup with no shared table), each side's own last 10 results in all competitions (ESPN team schedule, 5+ needed; `recentRow`), labelled lower confidence | needs graded page picks with the model-alone chance |
| Basketball | poll prior shrinks with games played, `k / (k + gp)`, k = 8 | same |
| Football | injuries by position and status (QB 6 NFL, 6.5 college, 5.5 UFL; out 1, doubtful .75, questionable .15; injured reserve only from news in the last 21 days; capped at QB + 4, at least 8), the league's own scoring average from the table | same |

Each v2 change is switched on for everyone only after the backtest shows it beats v1 on held-out games.

**Held-out backtest (8 December 2026).** `tools/heldout_v2.mjs` replays the page models walk-forward on real past
ESPN results (`tools/fetch_history.py`, run by `.github/workflows/history.yml` because the cloud proxy blocks ESPN)
and switches a v2 change on for everyone only when the newest 40% of games show a lower log loss AND a lower Brier.
The verdicts are in `model/params/flags.json`, read by `blend.flagV2(name)`: `soccerDC` on, `cbbPrior` on,
`injuryPositions` off (no injury reports exist for past games). The fitted model-and-market stacks it writes to
`stack.json` passed for the NBA and men's college basketball, not for soccer. The manual flag still turns every v2
change on. Report: `reports/heldout-v2-2026-12-08.md`.

## Calibration layer (`calibrate.js`, `calibration.py`)

The last step before a chance is shown: a fitted map from the chance given to the picked side to the share of such
picks that won. It applies to graded picks: the server's match forecasts (`forecaster.compute`, group
`game:<league>`) and props on the board (`edge.js propPick`, group `prop:<sport>:<stat>`). The broader groups
`prop:<sport>`, `game`, `prop` and `all` cover a pick whose own group has no fit.

| | |
|---|---|
| Methods | temperature (`s(T·logit p)`), Platt (`s(a·logit p + b)`, a light pull toward a = 1, b = 0), shrink toward the base rate (`r + (p − r)·w`, with `w = n / (n + k)` when picks carry the games behind them, so thin evidence is pulled further), isotonic (pool adjacent violators; only from 200 training picks) |
| Fitting | `node tools/fit_calibration.mjs --record record.json --props props.json [--write]`: the older 60% of each group trains, the newer 40% is held out |
| Kept only when | the held-out picks have a lower log loss AND a lower or equal Brier score AND no worse calibration error (10 buckets) than the raw chances; at least 60 training and 30 held-out picks |
| Saved in | `model/params/calibration.json`. Shipped maps: props for MLB strikeouts, soccer shots and shots on target, NBA rebounds, assists, threes, steals and blocks, NHL goals, assists, points and shots on goal (`tools/props_heldout.mjs`, see below); the page models' own chances `model:soccer:home`, `model:soccer:away`, `model:cbb` (`tools/game_calibration.mjs`, below). No `game:<league>` group, so graded server picks are not remapped |
| Side | never changes: every map is monotone, and a two-way pick at 50%+ stays at 50% or more |
| Ledger | the shown chance is `blended_prob`; `raw_prob` keeps the chance before the map; the version gets `+cal-1` when a map applied. A refit reads `raw_prob`, so maps never stack |
| Parity | `tests/test_calibration.py` checks `calibration.py` against `calibrate.js` on every method |

Calibration does not change which picks are made, so the hit rate, units, ROI and closing-line value stay the same;
only the stated chance (and the Brier score, log loss and calibration error that depend on it) moves.

### Props backtest (`tools/props_heldout.mjs`)

Replays the props meter (props-meter-1) walk-forward on two seasons of real box scores fetched by
`.github/workflows/props-history.yml` (`tools/fetch_props_history.py`: ESPN for NBA and five soccer leagues, the MLB
Stats API for pitchers). No source the site reads keeps past posted prop lines, so each player-game is judged at a
reference line: the player's median over the previous 10 games, rounded down to the half, plus a half. The report
gives the bias by line bucket, by role (NBA minutes, MLB batters faced, soccer regular starter or rotation) and by
side, and `CAL.fit` decides each map under the rule above. `--write` merges the kept maps into `calibration.json`.
Latest run: `reports/props-heldout-2026-12-09.md` (NBA points: no map; 12 sets with a map). NHL comes from ESPN
hockey box scores (players averaging 10+ minutes of ice time), and NBA rebounds, assists, threes, steals and blocks
from the same NBA box scores as points.

### Shrunk hit rates (`propprior.py`, `model/params/props_prior.json`)

A last-10 record of 10 of 10 is not a 100% chance. For each stat and side the backtest fits a Beta prior: `m` is the
side's base rate on the older 60% of player-games and `k` (games) is the strength from a grid of 0 to 100 that predicts
the next game best on the same part. The shrunk rate is `(hits + k·m) / (games + k)`, pushes left out. A prior ships
only when the shrunk rate beats the raw rate on the held-out 40% (it did for all 13 sets). A stat with no fitted prior
gets `m = 50%` and the median `k`, marked `neutral`. Board rows (`lab.py`) carry `adj` (L5, L10, L20 shrunk), `pMkt`
(the market's no-vig chance at that line and side) and `edgeMkt` (shrunk L10 minus `pMkt`, points); `edge.js` picks
carry `adj` and `edgeMkt`. Why, with the numbers: `reports/sharpness-2026-12-09.md`.

### Game recalibration (`tools/game_calibration.mjs`)

On the held-out games of `tools/heldout_v2.mjs`: reliability (ten ranges with n) and log loss and Brier for the model,
the model recalibrated, the no-vig closing line and what the site shows when the game is priced, per sport. A map is
fitted on the older 60% under the rule above; `--write` saves `model:<sport>` groups and switches on `gameCal` only if
at least one map wins. The maps apply only where the model's own chance is what is shown (no market and no ESPN chance):
`basketball.js` after the stack, `soccer.js` per outcome then renormalised. Latest: `reports/game-calibration-2026-12-09.md`
(soccer home and away and college basketball: on; NBA: no map beat the raw chances).

### Market blend (`tools/market_blend.mjs`)

Per sport, on priced held-out games (newest 40%): what the site shows today, the market alone, the model alone, a fitted
stack (logistic on logit model and logit market) and a plain mix `w·model + (1 − w)·market` (w in 0.05 steps). The
form is chosen on the training games only (older 75% fits, newer 25% judges) and refitted on all of them; it is adopted
only when the held-out log loss AND Brier beat today and it is no worse at the opening line. A paired bootstrap gives
a 90% range for the change. Adopted forms go to `model/params/stack.json` (`{b}` for a stack, `{mix}` for a plain mix;
`blend.js` reads both, the server's `blend.py` reads `{b}` only). Latest: `reports/market-blend-2026-12-09.md`: soccer
and NBA `mix: 0` (the market alone on a priced game), college a refitted stack.

### Model against market (`tools/model_vs_market.mjs`)

On the held-out games of `tools/heldout_v2.mjs` (newest 40%, live model): the model alone against the no-vig closing
moneyline, the side the model leans to bucketed by its gap to the close (hit rate and no-vig units), and whether the
market moved from the opening line toward the model's side by the close. Fetched and printed by
`.github/workflows/model-market.yml`. Latest: `reports/model-vs-market-2026-12-08.md`. It fits nothing.

## Backtest

`tools/backtest.mjs` replays a model walk-forward and scores it (Brier, log loss, accuracy, a 10-bucket calibration
table, units and ROI at the stored price, the mean closing-line movement) against three baselines: the market's
no-vig chance, the walk-forward league average, and always the market favourite. A change counts as better only if it
beats the baselines out of sample on log loss.

```
node tools/backtest.mjs --sport nba --market points --props propbook.json --logs logs.json [--from 2026-10-01]
node tools/backtest.mjs --sport nba --market moneyline --games games.json [--from 2026-10-01]
node tools/backtest.mjs --ledger --record record.json --props propbook.json
```

Data it needs, and where it comes from:

| Data | Stored today? |
|---|---|
| Graded props with line, side, result, first market and price, closing market | Yes: `propbook.json` (and `modelInfo` since Prompt 6) |
| Graded match forecasts with the model alone, market and shown chance | Yes: `record.json`; the model-alone chance only since Prompt 6 |
| Player game logs before each pick | Not stored. ESPN keeps them, so they can be rebuilt for any past date; nothing is lost by waiting. |
| Game results (scores) | Not stored for games without a forecast. ESPN keeps them. |
| Each game's opening and closing market price | **Was lost after 14 days** (`line_history.json`). Since Prompt 6, `price_archive.json` keeps one row per started game: the books' median no-vig chance at the first reading and the last reading before the start. |

Fitting the props model v2 (writes `model/params/props.json` and `reports/props-v2.md`):

```
node tools/fit_props.mjs --props propbook.json --logs logs.json [--sport nba] [--split 0.6] [--edge-before old-edge.js]
```

The regression gate (`tests/backtest_gate.test.js`, `model/backtest.config.json`) fails when a run's log loss on the
stored reference data gets worse than `reports/reference/backtest-reference.json` by more than the tolerance (0.005).
The reference data is the **synthetic** fixture in `tests/fixtures/backtest` (made by `tools/backtest_fixture.mjs`),
because this repository holds no production results. It guards the code; it says nothing about real performance.
