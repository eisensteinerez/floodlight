# Sharpness and honest record data, 9 December 2026

What this covers: how close our chances are to what happened, per sport and market, against the closing line; whether
the "Under 0.5" props near the top of the rankings are real edges; and what changed. Every number comes from data the
site already reads (ESPN results and box scores, the MLB Stats API, the closing lines saved with the history, and our own
graded ledger). Nothing was fitted on the games or player-games it is scored on: the newest 40% by date is held out.
Lower log loss and Brier are better. Full tables: `reports/game-calibration-2026-12-09.md` and
`reports/props-heldout-2026-12-09.md`.

## 1. Game picks: model against the closing line

| Sport and market | Held out | Model | Model, recalibrated | Closing market | What the site shows when priced | Map |
|---|---:|---|---|---|---|---|
| Soccer, top five leagues, 1X2 | 1606 | 1.0179 / 0.6092 | 1.0141 / 0.6068 | 0.9799 / 0.5834 | 0.9870 / 0.5882 | on (home: temperature, away: Platt, draw: none) |
| NBA moneyline | 616 | 0.5837 / 0.1987 | no map beat it | 0.5336 / 0.1794 | 0.5352 / 0.1799 | off |
| Men's college basketball moneyline | 2962 | 0.5709 / 0.1943 | 0.5642 / 0.1918 | 0.5162 / 0.1764 (2860 priced) | 0.5160 / 0.1767 | on (Platt) |

Each cell: log loss / Brier. Soccer is scored three-way.

**Where and why the close beats the model.**
- **Soccer.** The model undersells home sides that it rates as outsiders (said 10–20%, 23% won, n = 169) and oversells
  away sides in the 40–60% range (said 45% and 55%, won 39% and 44%, n = 395). That is a home-advantage shortfall in the
  model, not noise: the temperature and Platt maps fix most of it (home calibration error 3.1 → 1.0 points). The close
  still wins because it carries team news and money the model never sees.
- **College basketball.** The model is too sure of favourites: home sides it gives under 20% won 28% (n = 102), and
  every band from 10% to 60% won more than it said. The Platt map halves the calibration error (4.4 → 2.3 points).
- **NBA.** The model's bands wobble both ways (20–30% won 17%, 50–60% won 66%) with only 616 held-out games, and no
  map beat the raw chances on held-out data, so none is shipped. The gap to the close is the model missing information
  (rest, injuries, lineups), which a map cannot add.

**What changed.** The maps apply only where the model's own chance is what people see (no market and no ESPN chance
for that game). Where a market exists the shown chance is still the fitted blend, which is already within 0.007 log
loss of the close in soccer and level with it in college basketball. The soccer blend with the recalibrated model scores
0.9871 / 0.5881 against 0.9870 / 0.5882 today, so the blend stays as it is. Switched on by `gameCal` in
`model/params/flags.json`.

## 2. Player props: are the "Under 0.5" plays real edges?

**Short answer: mostly an artefact.** The hit rates are real base rates of low-count stats, but 10 of 10 is not 100%,
and on what we have published so far the market priced these better than we did.

**Box scores (held out, reference lines).** Unders at a 0.5 line clear most of the time for everyone, so a high hit
rate is the base rate, not an edge. The side's base rate per stat:

| Stat | Under base rate | Held-out unders at 0.5 | Said | Won | After 10 of 10: n | won | shrunk says |
|---|---:|---:|---:|---:|---:|---:|---:|
| NHL goals | 84.6% | 20217 | 81.3% | 84.4% | 5830 | 91.7% | 91.6% |
| NHL assists | 77.4% | 18609 | 75.4% | 76.5% | 2168 | 83.1% | 84.9% |
| NHL points | 72.8% | 15004 | 70.4% | 70.4% | 916 | 80.5% | 83.3% |
| Soccer shots on target | 79.6% | 24486 | 79.2% | 78.3% | 6810 | 91.7% | 90.9% |
| Soccer shots | 67.1% | 13805 | 70.9% | 67.0% | 2958 | 95.6% | 85.4% |
| NBA blocks | 74.2% | 6655 | 72.5% | 73.8% | 639 | 84.0% | 84.1% |
| NBA threes | 69.9% | 1881 | 75.9% | 78.8% | 717 | 97.1% | 90.0% |

A player who went 10 of 10 on an under cleared it next time 80–97% of the time, never 100%. The shrunk rate
(hits + k·m) / (games + k), with m the base rate above and k fitted on the older 60%, predicts the next game better
than the raw last-10 rate for every stat (held-out log loss, e.g. NHL goals 0.6719 → 0.4164, soccer shots on target
0.7288 → 0.5023).

**Our graded ledger (75 props with a saved market chance, real posted lines).**

| | Graded | Raw L10 said | Shrunk L10 | Meter said | Market said | Won |
|---|---:|---:|---:|---:|---:|---:|
| All props | 75 | 81.8% | 69.1% | 70.9% | 62.2% | 57.3% |
| Under 0.5 | 31 | 89.4% | 76.2% | 80.0% | 70.8% | 67.7% |
| NHL goals under 0.5 | 10 | | | 81.5% | 71.9% | 60.0% |

| Forecast, scored on the 75 | Log loss | Brier |
|---|---:|---|
| Raw last-10 hit rate (what the Lab board ranks by) | 0.8813 | 0.3003 |
| Shrunk last-10 hit rate | 0.7142 | 0.2551 |
| Props meter (the chance we show) | 0.6943 | 0.2478 |
| Market's no-vig chance | 0.6687 | 0.2374 |

Ranking the 75 by raw last-10 rate puts 19 under-0.5 plays in the top 25 (15 won); ranking by edge against the market
puts 12–13 there (14–15 won), at prices the market rated 60–61% instead of 69%. Picks the meter liked far more than the
market (gap of 15 points or more, n = 11) won 64% against 59% the market said: too few to call an edge. Why the meter's
biggest disagreements disappoint: the props on the board are the ones where the meter is furthest from the market, and
the market knows things a last-10 count does not (opponent, line-up, ice time). With 75 graded props nothing is fitted
on the ledger; the rule needs at least 60 training and 30 held-out picks per group.

**What changed.**
- Board rows (`/api/lab/board`, and every page that reads it) now carry `adj` (shrunk L5, L10 and L20 with hits, games,
  k, m and whether the prior was fitted), `pMkt` (the market's no-vig chance at that line and side, books averaged) and
  `edgeMkt` (shrunk L10 minus `pMkt`, in points). Picks built by `edge.js` carry `adj` and `edgeMkt` too. The board's own
  order is the Lab's to change; sorting by `edgeMkt` is the measure this report supports.
- New calibration maps for NBA rebounds, assists, threes, steals and blocks and NHL goals, assists, points and shots on
  goal (held-out log loss and Brier both lower, calibration error no worse). Home and Predictions rank props by the
  supported edge (our calibrated chance minus the market), so these maps feed their ranking directly. On box scores the
  NHL goals map nudges the under up (the meter was 3 points too modest there); the ledger's 10 NHL goal unders went the
  other way, which is a sample of 10.

## 3. `/api/stats/calibration`

Read-only, from the graded ledger and the two committed backtest reports. Reliability buckets with n, Brier and log loss
against the market where both chances were saved, per kind, sport and prop type. Documented in `docs/api-stats-calibration.md`.

## Method in one place

- Hold-out: newest 40% by date per sport or set. Maps (`model/calibrate.js` fit): temperature, Platt, shrink, isotonic
  (isotonic only from 200 training picks); kept only if held-out log loss AND Brier are lower and calibration error is
  no worse.
- Priors (`tools/props_heldout.mjs`, `model/params/props_prior.json`): m per stat and side = the training base rate;
  k from a grid (0 to 100 games) minimising training log loss; shipped only where the shrunk rate beats the raw rate on
  held-out player-games. A stat with no fitted prior gets m = 50% and the median k, labelled neutral.
- Reference lines: no source the site reads keeps past posted prop lines, so the box-score test uses the player's median
  over the previous 10 games, rounded down to the half plus a half. That is not a posted line; the ledger section uses
  real posted lines.
