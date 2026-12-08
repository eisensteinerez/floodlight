# Calibration gap, 2026-12-08: the 71% against 63%

> [!summary] In plain words
> The record said we expected 71% and hit 63% (84 of 133). The arithmetic is right: 71% sits just past the top of the
> likely range for 133 picks (about 55% to 71%), about 2 standard errors away. That is borderline evidence that the model
> is too sure of itself, not proof. The record also mixed two sets of picks: the hit rate counted all 133, while units and
> ROI counted only the 76 with a saved price. The page now says which picks each number covers. The per-sport and
> per-bucket tables below need the production ledger, which this environment cannot reach; the tool that makes them is
> ready to run on the server.

## What was checked, and how

| Check | Result | Evidence |
|---|---|---|
| 84 / 133 | 63.2% | arithmetic |
| Wilson 95% interval, 84 of 133 | 54.7% to 70.9% | `tools/calibration_gap.py wilson()`, unit-tested |
| Shortfall against 71%, in standard errors | 1.99 | `z_gap(0.71, 84/133, 133)` |
| By-sport rows add up to the headline | yes: 22+22+18+22 = 84, 16+15+13+5 = 49 | the owner's screenshot; the test fixture reproduces it |
| Picks behind the units (6.5u / 8.6% ROI) | about 76 | 6.5 / 0.086 = 75.6 |
| Priced picks only (excluding unpriced college football), owner's numbers | 62–44 (58.5%), interval 49.0% to 67.4% | `wilson(62, 106)` |
| Is "expected" computed over the same picks as "actual"? | **Yes.** Both are means over the same graded set (hits and misses whose start has passed). | `history.js stats()`: `rate = won / g.length`, `said = mean(ours) over g` |
| Do units and the hit rate cover the same picks? | **No.** Units and ROI cover only picks with a saved price (a book price or the market's chance); the hit rate covers all graded picks. | `history.js stats()`: `paid = g.filter(dec(price, mkt))` |

The second "No" is the presentation bug the prompt asked about. It is fixed in the record presentation only (U4): a
basis line says "Hit rate covers all 133 graded picks. Units and ROI cover the 76 picks that had a saved price.", a
second line gives the priced picks' own record, and each by-sport row says "priced x of n" or "Not tracked, no price
saved". No grading, stored result or model changed.

## The tables

`python tools/calibration_gap.py` reads the same ledgers the record reads (record.json for match forecasts from the
server's `forecaster.py`, propbook.json for player props logged with the chance the Predictions page showed) and
writes every table item 11 asks for: all picks, by sport, by pick type, by source, by model version, reliability
buckets, time before start, and model-market disagreement. Each row has n, mean stated chance, actual hit rate, the
Wilson interval, the gap in standard errors, Brier score, log loss, the market's Brier score on the picks that saved a
market chance, and the hit rate of always taking the market favourite. A last section names the slice that carries
most of the missing hits.

**Run here, it found no graded picks**: this cloud copy has no production ledger and cannot reach the live site or its
database. Run it on the server, or save `/api/record?receipts=1` and `/api/props/record?receipts=1` while signed in and
pass them with `--record` and `--props`, then replace this section with its output. It only reads.

Two things it cannot say at this sample size, whatever the data: a slice of about 30 picks has a 95% range about ±17
points wide, so a per-sport or per-bucket gap is a lead for the backtest, not a finding; and "model version" will mostly
read "Not recorded", because neither ledger saves one yet.

## What this means for the model work

- **Prompt 6 (backtest harness and ledger fields).** Save `model_version`, the source (server forecaster or page model)
  and the market's chance on every pick, so this report can be rebuilt offline and split by version. The tool already
  reads `model_version` wherever it appears.
- **Prompt 7 (props model v2, evidence grade).** Check whether the supported edge is over-stated: compare the hit rate
  of picks by supported-edge band with the chance they were given, and the model's Brier score with the market's on the
  same lines. If the market scores better, the edge is not supported.
- **Prompt 8 (game models).** The 1.99 standard-error shortfall, if it holds on the full ledger and the backtest, points
  at over-confidence. Test a stronger blend toward the market, or shrinking probabilities toward the base rate, in the
  backtest first; change nothing live on this record alone.
- **Not a model bug, already fixed in the presentation:** units and hit rate covered different picks. College football
  (22–5, no price) lifted the headline hit rate; priced picks alone were 62–44.
