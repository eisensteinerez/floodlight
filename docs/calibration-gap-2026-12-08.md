# Calibration gap, 2026-12-08: the 71% against 63%, on the real ledger

> [!summary] In plain words
> The whole gap comes from player props. Game picks (58 NFL and college football forecasts from the server) said 72%
> and won 71%, right on target. Props (75 graded) said 71% and won 57%, about 2.6 standard errors short, and the
> market's own chance scored better than ours on those same props. All 75 props come from one evening (24 November,
> 13 games), so they move together and prove less than 75 separate picks would. The units and ROI (−6.5u, −8.6%) come
> from the props alone: no game pick had a market chance saved, because of a bug in how football prices were
> recorded. That bug is fixed for new picks. No calibration was switched on: there are too few picks to fit one and
> still check it on picks it has not seen.

Data: `/api/record?receipts=1` (58 entries, 41–17) and `/api/props/record?receipts=1` (76 entries, 43–32, 1 void),
saved signed in on 2026-12-08 about 15:00 UTC. Every receipt in both files verifies against its fingerprint
(`gradebook.receipt_ok`: 58 of 58, 76 of 76). Games run 24 November to 8 December; every prop started on the evening
of 24 November. The raw files are not committed; the tables below were made from them by
`python tools/calibration_gap.py --record record.json --props props.json` (read-only).

## What the data shows

| Question | Answer | Evidence |
|---|---|---|
| Is 71% vs 63% real? | Borderline: 84 of 133, interval 55% to 71%, 2.1 standard errors short. | All graded picks, below |
| Which pick type? | **Props**: said 71%, won 57% (43 of 75), 2.6 SE short. Games: said 72%, won 71% (41 of 58), 0.2 SE. | By pick type |
| Which sport? | **NHL props** carry 6.7 of the 10.7 missing hits: said 76%, won 58% (22 of 38). NBA props 65% vs 58%. College football games did better than stated (77% vs 81%). | By sport |
| Which probability range? | 70–79%: said 76%, won 61% (n = 38). The 80%+ picks were on target. | Reliability buckets |
| Graded source? | Page props model (`model/props.js` v1) 2.6 SE short; server `forecaster.py` on target. | By source |
| Market disagreement? | No pattern a 25-pick slice can show (44%, 67%, 62% won by gap band). | Disagreement |
| Does our props chance beat the market's? | **No.** Same 75 props: log loss 0.694 ours vs 0.669 market; Brier 0.248 vs 0.237. Any weight on our chance made the blend worse (0.669 market alone, 0.674 half and half). | below |
| Close-to-start effect? | The "6–24 hours" slice is the props slate, so it is the same finding, not a timing effect. | Time before start |
| Units and hit rate over the same picks? | **No.** The hit rate covers 133; units and ROI cover the 75 props, paid at the market's no-vig chance (no book price was saved). The 58 game picks had no market chance at all. | below |
| Closing-line value | Props: −0.3 points on average (75 with a later reading; most say "same line, same price"). Games: not measurable, no market saved. | `tools/fit_calibration.mjs` |

### Why game picks had no market (a ledger bug, fixed)

`forecaster.gather_football` saves the sportsbook's chance as `{pH, margin, total}`. `record.py` only kept a market
shaped `{home, away}`, so every NFL and college forecast was locked with `market: None`: no market chance, no units,
no ROI and no closing-line value for any game pick. `record._market_sides` now reads both shapes, so new game picks keep
the market's chance (and count in units at that chance, as the site already does for props). Old picks are not
backfilled; their receipts are unchanged.

### The record's presentation (U4, already merged in PR 86)

The record now prints its basis under the headline: with this ledger, "Hit rate covers all 133 graded picks. Units and
ROI cover the 75 picks that had a saved price." and "Priced picks only: 43–32 (57%)". The by-sport rows say "priced x
of n" or "Units: not tracked, no price saved". Earlier I estimated the priced picks as 62–44 by leaving out college
football; the real ledger shows they are exactly the props.

### The props slate is one evening

All 75 graded props started between 23:00 and 03:00 UTC on 24–25 November, from 13 games (11 props from one game).
Props from the same game are linked (a quiet power play sinks every power-play-point Over), so the effective sample is
well under 75. The props ledger has no prop logged since: `/api/props/record` keeps 120 days and returned nothing
after 24 November. Either the board stopped logging props (`/api/props/seen` is only sent when someone opens
Predictions) or no line passed the lock checks. That is a pipeline question, not a model one, and it caps every props
model decision until more slates are graded.

## Calibration layer on this data

`node tools/fit_calibration.mjs --record record.json --props props.json` (older 60% fits, newer 40% judges): **nothing
switched on.**

| Group | Picks | Held out | Result |
|---|---:|---:|---|
| All | 133 | 54 | Every method worse on the held-out picks (log loss 0.534 raw; 0.584 temperature, 0.587 Platt, 0.584 shrink). The older 60% is mostly the over-confident props slate and the newer 40% the well-calibrated game picks, so a map fitted on props hurts games. |
| Props | 75 | 30 | Too few to fit and check (needs 60 and 30). |
| Games | 58 | 24 | Too few, and already on target. |
| Any sport or stat | 1 to 38 | | Too few. |

The props evidence points one way (our chance is too high and the market's is better), but it is one evening. Fitted
on part of that evening and checked on the rest, a map would be judged on the same games it learned from, which is not
held-out evidence. It switches on by itself when `fit_calibration.mjs --write` finds a win on later slates.

## The tables

Read-only analysis of graded picks: the chance we gave against the share that won. Push, void and not graded picks are left out, as on the site. *Gap (SE)* is how many standard errors the actual rate sits below the stated one (positive means over-confident). *Market Brier* scores the market's chance on the picks that saved one; *Favourite won* is the hit rate of always taking the market favourite on the same games or lines.

### All graded picks

| Set | n | Said | Won | 95% range | Gap (SE) | Brier | Log loss | Market Brier (n) | Favourite won (n) |
|---|---:|---:|---:|---|---:|---:|---:|---:|---:|
| All | 133 | 71% | 63% | 55%–71% | 2.1 | 0.224 | 0.639 | 0.237 (75) | 63% (75) |

### By sport

| Sport | n | Said | Won | 95% range | Gap (SE) | Brier | Log loss | Market Brier (n) | Favourite won (n) |
|---|---:|---:|---:|---|---:|---:|---:|---:|---:|
| NHL | 38 | 76% | 58% | 42%–72% | 2.5 | 0.250 | 0.705 | 0.231 (38) | 63% (38) |
| NFL | 37 | 68% | 59% | 43%–74% | 1.1 | 0.236 | 0.665 | 0.243 (6) | 50% (6) |
| NBA | 31 | 65% | 58% | 41%–74% | 0.8 | 0.244 | 0.681 | 0.245 (31) | 65% (31) |
| College football | 27 | 77% | 81% | 63%–92% | -0.6 | 0.149 | 0.461 | – (0) | – (0) |

### By pick type

| Type | n | Said | Won | 95% range | Gap (SE) | Brier | Log loss | Market Brier (n) | Favourite won (n) |
|---|---:|---:|---:|---|---:|---:|---:|---:|---:|
| Prop | 75 | 71% | 57% | 46%–68% | 2.6 | 0.248 | 0.694 | 0.237 (75) | 63% (75) |
| Game | 58 | 72% | 71% | 58%–81% | 0.2 | 0.194 | 0.566 | – (0) | – (0) |

### By source

| Source | n | Said | Won | 95% range | Gap (SE) | Brier | Log loss | Market Brier (n) | Favourite won (n) |
|---|---:|---:|---:|---|---:|---:|---:|---:|---:|
| Page model (props, logged by propbook.py) | 75 | 71% | 57% | 46%–68% | 2.6 | 0.248 | 0.694 | 0.237 (75) | 63% (75) |
| Server (forecaster.py) | 58 | 72% | 71% | 58%–81% | 0.2 | 0.194 | 0.566 | – (0) | – (0) |

### By model version

| Version | n | Said | Won | 95% range | Gap (SE) | Brier | Log loss | Market Brier (n) | Favourite won (n) |
|---|---:|---:|---:|---|---:|---:|---:|---:|---:|
| Not recorded | 133 | 71% | 63% | 55%–71% | 2.1 | 0.224 | 0.639 | 0.237 (75) | 63% (75) |

### Reliability buckets

| We said | n | Said | Won | 95% range | Gap (SE) | Brier | Log loss | Market Brier (n) | Favourite won (n) |
|---|---:|---:|---:|---|---:|---:|---:|---:|---:|
| Under 50% | 4 | 44% | 0% | 0%–49% | 1.8 | 0.195 | 0.581 | 0.190 (4) | 100% (4) |
| 50–59% | 22 | 55% | 64% | 43%–80% | -0.8 | 0.239 | 0.672 | 0.226 (10) | 70% (10) |
| 60–69% | 35 | 66% | 54% | 38%–70% | 1.5 | 0.254 | 0.702 | 0.246 (20) | 50% (20) |
| 70–79% | 38 | 76% | 61% | 45%–74% | 2.2 | 0.263 | 0.732 | 0.279 (26) | 58% (26) |
| 80–89% | 29 | 84% | 79% | 62%–90% | 0.7 | 0.167 | 0.521 | 0.183 (14) | 71% (14) |
| 90%+ | 5 | 93% | 100% | 57%–100% | -0.6 | 0.005 | 0.068 | 0.062 (1) | 100% (1) |

### Time before start

| Published | n | Said | Won | 95% range | Gap (SE) | Brier | Log loss | Market Brier (n) | Favourite won (n) |
|---|---:|---:|---:|---|---:|---:|---:|---:|---:|
| Under 1 hour | 44 | 71% | 70% | 56%–82% | 0.1 | 0.182 | 0.534 | – (0) | – (0) |
| 1–6 hours | 6 | 68% | 67% | 30%–90% | 0.1 | 0.237 | 0.669 | 0.198 (5) | 80% (5) |
| 6–24 hours | 77 | 71% | 58% | 47%–69% | 2.5 | 0.239 | 0.675 | 0.240 (70) | 61% (70) |
| Over a day | 6 | 75% | 67% | 30%–90% | 0.5 | 0.323 | 0.905 | – (0) | – (0) |

### Model and market disagreement

| Gap to market | n | Said | Won | 95% range | Gap (SE) | Brier | Log loss | Market Brier (n) | Favourite won (n) |
|---|---:|---:|---:|---|---:|---:|---:|---:|---:|
| Under 5 points | 25 | 64% | 44% | 27%–63% | 2.1 | 0.286 | 0.779 | 0.276 (25) | 56% (25) |
| 5–9 points | 24 | 71% | 67% | 47%–82% | 0.5 | 0.223 | 0.636 | 0.221 (24) | 67% (24) |
| 10+ points | 26 | 77% | 62% | 43%–78% | 1.9 | 0.234 | 0.667 | 0.216 (26) | 65% (26) |
| No market saved | 58 | 72% | 71% | 58%–81% | 0.2 | 0.194 | 0.566 | – (0) | – (0) |

### Where the gap sits

- By probability range: **70–79%** carries 5.8 of the 10.7 missing hits (54%) from 38 picks.
- By sport: **NHL** carries 6.7 of the 10.7 missing hits (63%) from 38 picks.
- By time before start: **6–24 hours** carries 9.9 of the 10.7 missing hits (93%) from 77 picks.
- By model and market disagreement: **Under 5 points** carries 5.1 of the 10.7 missing hits (47%) from 25 picks.

With 133 graded picks the 95% range for the hit rate is 55% to 71% (about ±8 points). A slice of 30 picks has a range about ±17 points wide, so a per-sport or per-bucket gap is a lead to test in the backtest, not a finding.

## What this means for the model work

- **Props (Prompt 7 and the calibration layer).** The gap is here. The supported edge looks over-stated: the market
  beat our chance on the same lines. First, get more graded slates (the pipeline question above). Then re-run
  `fit_calibration.mjs` on props alone, and test a market blend for props (today props are the meter alone) and props
  v2, in the replay on rebuilt game logs.
- **Game picks (Prompt 8).** On target on 58 picks; no calibration needed now. The fix above starts saving the market's
  chance, so the fitted market blend and the "Model vs market" threshold can be tested once enough game picks carry
  one. Until then the current weights stay.
- **Ledger.** `modelInfo` (model alone, market, shown, closing, and now `raw_prob`) was saved on new picks since PR 95
  but was not in the exports; the exports now include it.
