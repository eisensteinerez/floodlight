# Prompt 7 report: props model v2

> [!summary] In plain words
> A pick's side used to be flipped toward whichever side beat the market, so every edge on the board came out
> positive. Now the pick is always the side our model prefers, and the edge can be negative. On the busiest day of the
> test data the average raw edge fell from +11.4 to −0.9. That fix is live. The new props model (v2) is built and
> tested, but it is **off** behind `fl.flag.propsV2`. Its settings were fitted only on made-up data, because the real
> results are on the server, so nothing about real players can be claimed yet.

## What changed

| Section | Commit | What |
|---|---|---|
| 7.1 side fix (on) | 2d55452 | `edge.js propPick`: the side is the one the model gives over 50%, read on its own. The old code flipped the pick to the other side when our chance was below the market's, so no pick could have a negative edge. An even reading keeps the board's side. `tools/board_edge.js` measures the board's mean raw edge. |
| 7.2 model | 9d65f08 | `model/props.js judge2`: the spread chosen from the player's own numbers (negative binomial, Poisson or normal with continuity correction), `p_over + p_under + p_push = 1`, one reading instead of the hit rate and curve counted twice, a back-to-back adjustment (capped at 12%), Platt calibration only from a fit on 200+ outcomes, a 95% interval and the top 3 drivers. `model/base.js` adds `lgamma`, `nbPmf`, `nbCdf`. v1 (`judge`) is unchanged. |
| 7.3 fitting | 80ed55d | `tools/fit_props.mjs`: per sport and stat family, walk-forward, by log loss. Parameters in `model/params/props.json` with the training window and metrics; the comparison in `reports/props-v2.md`. The backtest can replay v2 (`propsRun({version: 'v2'})`). The synthetic fixture gained rebounds, assists and threes (a second random stream, so the points data and the Prompt 6 reference did not change). |
| 7.4 flag | b75f282 | `meter.js`: v2 only with `fl.flag.propsV2` (localStorage `fl.flag.propsV2 = 1` or `?propsV2=1`). Then the parameters load, `flMeter.VERSION` is `props-meter-2` (saved with each new pick through Prompt 6's ledger fields), picks carry `pPush`, `range`, `drivers`, `calibrated`, `modelVersion`, and the evidence panel's likely range uses v2's interval. The Lab page loads `model/base.js`. |

## v1 against v2 (synthetic fixture, test days only)

| Family | n | v1 log loss | v2 log loss | Market | v1 ROI | v2 ROI |
|---|---:|---:|---:|---:|---:|---:|
| Points | 209 | 0.674 | 0.666 | 0.632 | 2.4% | 5.6% |
| Rebounds | 188 | 0.667 | 0.662 | 0.650 | −6.7% | 1.3% |
| Assists | 141 | 0.668 | 0.660 | 0.618 | −30.6% | −28.6% |
| Threes | 157 | 0.654 | 0.638 | 0.594 | −2.7% | −0.9% |

v2 is better than v1 in every family on this data, and worse than the market in every family. Calibration tables,
Brier scores and every parameter are in `reports/props-v2.md`.

**Rejected, with numbers** (test log loss with → without, paired t; kept only at t ≥ 1.64):

- Points: opponent 0.6699 → 0.6672 (worse), minutes 0.6672 → 0.6664 (worse), back-to-back +4% 0.6644 vs 0.6664 (t 0.55, chance), calibration 0.6701 vs 0.6664 (worse). Points were made with no back-to-back effect, and it was rejected.
- Rebounds: venue (worse), opponent (t 0.35), minutes (t 0.62), calibration (worse). Back-to-back −12% kept (t 1.82); the true effect in the fixture is −8%.
- Assists: venue (t 0.84), opponent, minutes, back-to-back −12% (0.6783 vs 0.6599, worse), calibration (t 0.82). The fixture has a −8% back-to-back effect for assists too; the test window was too small to confirm it.
- Threes: opponent (worse), minutes (t 0.52), back-to-back −4% (t 1.00), calibration (t 0.68). Venue was kept (t 2.43) although the fixture has no venue effect for threes: one false positive in about 20 tests, as expected at this threshold.

## Left out (would need a new feed)

- **Opponent allowed per game and pace.** The prop pages load the player's own games, not each team's defence or
  possessions. The only opponent signal available is the player's own history against that team (v1's adjustment,
  which the fitting mostly rejected).
- **Teammates out.** The injury report is read, but turning "a teammate is out" into more minutes or shots needs the
  teammates' game logs, which a prop page does not load.
- **Confirmed lineups, weather, opponent strength ratings.** Not read today (vault note); no new source added.

## What the data can and cannot prove

The real ledger holds about 76 graded props across every stat. That is far too few to fit anything per family: the
synthetic test windows above (140 to 210 props each) can only tell apart settings that differ by more than about 0.01
in log loss, and even then one test in twenty passes by chance. To decide whether v2 should be on, run
`tools/fit_props.mjs` on rebuilt ESPN game logs and every posted line in `propbook.json` (the replay scores every past
line, not only the published picks), and turn the flag on only if v2 beats v1 and the baselines there.

The side fix does not need that evidence: picking a side because it beats the market guarantees a positive raw edge
whether or not there is one, which is the selection bias the prompt asked to remove.

## Behaviour changed beyond the model

- Pick sides on Home, Predictions, Prop Explorer and the Lab can differ from before: a pick whose market is keener
  than our reading now shows a negative raw edge (Predictions hides it under the default "edge 0 or more" filter)
  instead of switching to the other side. `tests/markets_feed.test.js` was updated: Saquon Barkley's rush-yards pick is
  now the Under (8 of the last 10 under), and that Under is hot by the unchanged Hot rule.
- Home's "Best edge" card can show a negative number when no pick on the board has a positive one.

## Tests

| Suite | Result |
|---|---|
| pytest | 310 passed |
| Node: props v2 (9), backtest gate (6), core, data client, correlation, labcore, market, markets feed, parlay, record widget, soccer rank | all passed |
| Browser: p7 props (5, at 1280 and 390, flag off and on, the Lab), p6 model pins, p2 to p5, ui_lab, ui_daily, ui_growth, u1 to u8 | all passed |
| Browser: ui_a11y | 15 of 16 in the full run (test 13, the same overlay-timing failure as in Prompt 6's full run); 16 of 16 twice when run alone in the same copy |

## Design skills

None. No screen was redesigned; the only visible change is which side a pick takes.
