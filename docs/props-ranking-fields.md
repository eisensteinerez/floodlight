# Player props: the ranking fields

Which numbers rank a prop, where each comes from, and what each page uses today (checked on main, v1.100). Owned by
the Model thread (`edge.js`, `market.js` `supported()`, `propprior.py`, `model/calibrate.js`); the pages that sort are
named per row. Method and evidence: `reports/sharpness-2026-12-09.md`.

## The fields

| Field | On | What it is | Range |
|---|---|---|---|
| `ours` | picks (`edge.js propPick`) | the props meter's chance for the side, through the stat's calibration map (`prop:<sport>:<stat>` in `model/params/calibration.json`) | 0–1 |
| `market` | picks | the market's no-vig chance for the same side and line (books averaged) | 0–1, or null when no book prices both sides |
| `edge` | picks | `ours − market`, points, rounded | null without `market` |
| `sedge` | picks (`market.js supported()`) | **the edge score, the number to sort by**: `edge`, capped at the player's own record against the price (`edgeMkt`, when known and smaller), × the confidence below. A play whose own last 10 games barely beat the price scores about 0 | points |
| `confidence` | picks | **the confidence, the second sort**: what stands behind the pick, 0–1: sample size `games/20` capped at 1 (5 games 0.25, 10 games 0.5; was `√(games/15)` before msg-20), gaps, minutes, injury report, providers, data checks, line moves (not the agreement cap) | 0–1 |
| `strength` | picks | `confidence` in words: strong (0.75+), moderate (0.45+), limited | text |
| `agree` | picks | the agreement cap as a factor: `max(0, edgeMkt) / edge` when the record is below the meter, else null | 0–1 or null |
| `support`, `cut` | picks | all cuts multiplied (confidence × agreement), so `edge × support` rounds to `sedge`; and the reasons | 0–1, list |
| `l5`, `l10`, `l20` | board rows (`/api/lab/board`) | raw hit rates over the last 5, 10, 20 games at the line, pushes left out | 0–100 |
| `adj.l5`, `adj.l10`, `adj.l20` | board rows; `adj` also on picks | the hit rate **shrunk** toward the stat's base rate: `{rate, hit, n, k, m, prior}`, `rate = (hit + k·m)/(n + k)`; `prior` is `fitted` (from `model/params/props_prior.json`) or `neutral` (m = 50%, median k) | `rate` 0–1 |
| `pMkt` | board rows | the market's no-vig chance for the row's side at its exact line | 0–1 or null |
| `edgeMkt` | board rows; also on picks | `adj.l10.rate − pMkt`, points, one decimal; on picks it is for the pick's own side | null without `pMkt` |
| `bySide.over`, `bySide.under` | board rows | `{adj10, pMkt, edgeMkt}` for each side of the line | |

## Since msg-18 (Dec 9)

- The edge score (`sedge`) is capped by agreement: the meter's edge counts only as far as the player's own record
  beats the price. Rantanen Over 0.5 points (meter +9, own record +0.1) now scores 0 and says why.
- NHL props at a 0.5 line rank only from a raw edge of 20 points (`market.js HALF_LINE_MIN`): on the graded record our chance ran about 20 points above what happened in every calibration bucket with 10+ picks (54 picks: said 75%, won 54%; the other props ran 9 points high). Below that they score 0 with the reason.
- NHL goal props are not ranked (`market.js UNRANKED`): they lost on the graded record (14 picks, −5.6 units), and the
  held-out rule in `tools/props_record.py` picked them. They stay on the boards and are still recorded.
- Evidence: `reports/props-record-2026-12-09.md`.

## What ranks what (main, v1.100)

| Page | Sort | Field |
|---|---|---|
| Home, Top plays (`daily.js` via `flFeed.ranked`) | best first | `sedge` |
| Predictions (`predictions.js`, `market.js SORTS.edge`) | default "edge" | `sedge` |
| Lab desk and watchlist, "Best edge" (`labdesk.js`) | | `sedge` |
| Lab desk and watchlist, "Best L10 hit rate" (`labdesk.js l10Of`) | | raw last-10 rate from the games |
| Prop board order from the server (`/api/lab/board`) | | raw last-10 rate (`l10`) |
| Onboarding picks (`onboard.js`) | | grade, then `sedge` |

So the edge ranking everywhere is `sedge`, which is the calibrated meter against the market, already cut for small
samples. That is the right number to rank by: on the 75 graded props with a saved market chance the meter (log loss
0.6943) predicted better than the shrunk last-10 rate (0.7142), which predicted far better than the raw last-10 rate
(0.8813). The shrunk rate and `edgeMkt` are for **showing** a hit rate honestly and for the hit-rate sorts: anywhere a
page sorts or labels by "L10 hit rate", `adj.l10.rate` is the honest version (10 of 10 reads as about 85–92%, not 100%).
Two places still use the raw rate: the Lab's "Best L10 hit rate" sort and the board's server order. Both are the
Lab's to switch; the fields are on every row.
