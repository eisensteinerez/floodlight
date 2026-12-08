# Record stats API: `/api/record/stats`

The track record in a shape a page can chart directly. Owned by the Model thread (`recordstats.py`); the arithmetic is
Pick history's (`history.js`, `recordmath.js`), and `tests/ui_dec8/r6_record_stats.test.js` checks the two agree.

```
GET /api/record/stats?days=0|7|30|90|365&kind=all|match|prop
```

`days=0` (default) is all time. `kind` picks match forecasts, player props or both. Public, cached for a minute, and
answered from memory (it never queues behind the odds requests).

## Rules every figure follows

- **Real graded picks only.** A hit or a miss whose start has passed. Push, void and unknown are counted apart and
  never as hits. Test picks never count.
- **Sample size travels with every number.** Each group has `n` (graded), `won`, `lost`, `push`, `void`, `staked`.
- **Small samples show counts only.** `tier` is `early` under 25 graded picks: `rate`, `ci`, `said`, `gap`, `units`
  and `roi` are `null`, so a chart cannot draw a figure the data does not support. `small` (25 to 99) means show it
  with a "Limited sample" label. `full` is 100 and over.
- **Reliability** ranges need 10 picks (`few: true` below that, `rate` and `ci` null).
- **Units** are 1 unit a pick at the book's saved price, else at the market's no-vig chance. `staked` says how many
  graded picks had either; the rest are not in units or ROI.

## Fields

| Field | What it is |
|---|---|
| `totals` | one group over everything in the window |
| `byKind` | `match` (Match forecasts) and `prop` (Player props) |
| `byConfidence` | the confidence tag saved with the pick: `Strong`, `Lean`, `Toss-up` (matches), `High`, `Medium`, `Low` (props), in that order |
| `bySport` | NFL, College football, Soccer, NBA, NHL, MLB, ...; largest first |
| `byPropType` | `key` `<sport>:<stat>` (e.g. `nhl:ppp`), `label` "NHL · Power-play points"; largest first |
| `reliability` | six chance ranges: `lo`, `hi`, `n`, `won`, `said` (average chance given), `rate`, `ci`, `few` |
| `unitsOverTime` | one point per day games were played (Eastern): `date`, `n`, `won`, `staked`, `units`, and running `cumN`, `cumWon`, `cumStaked`, `cumUnits` |

A group: `key`, `label`, `n`, `won`, `lost`, `push`, `void`, `tier`, `rate` (0 to 1), `ci` ([low, high], Wilson 95%),
`said` (average chance we gave), `gap` (rate minus said, in points; negative means too confident), `staked`,
`stakedWon`, `units`, `roi` (per unit staked), and:

- `vsMarket`: on graded picks that saved both chances, `n`, `modelBrier`, `marketBrier`, `modelLogLoss`,
  `marketLogLoss` (lower is better).
- `clv`: `n` picks with a closing-line verdict, `beat`, `rate`; `moveN` and `move` (average move of the market's
  chance for our side between publication and the close, in points; positive means the market moved our way).

## Example (the record on 8 December 2026, trimmed)

```json
{
 "version": "record-stats-1",
 "window": {
  "days": 0,
  "from": null,
  "kind": "all"
 },
 "tiers": {
  "early": 25,
  "full": 100,
  "reliabilityMin": 10
 },
 "totals": {
  "n": 133,
  "won": 84,
  "lost": 49,
  "push": 0,
  "void": 1,
  "tier": "full",
  "rate": 0.632,
  "ci": [
   0.547,
   0.709
  ],
  "said": 0.712,
  "gap": -8.055,
  "staked": 75,
  "stakedWon": 43,
  "units": -6.466,
  "roi": -0.086,
  "vsMarket": {
   "n": 75,
   "modelBrier": 0.248,
   "marketBrier": 0.237,
   "modelLogLoss": 0.694,
   "marketLogLoss": 0.669
  },
  "clv": {
   "n": 25,
   "beat": 10,
   "rate": 0.4,
   "moveN": 72,
   "move": -0.082
  }
 },
 "byConfidence": [
  {
   "key": "Strong",
   "label": "Strong",
   "n": 27,
   "won": 22,
   "lost": 5,
   "push": 0,
   "void": 0,
   "tier": "small",
   "rate": 0.815,
   "ci": [
    0.633,
    0.918
   ],
   "said": 0.837,
   "gap": -2.185,
   "staked": 0,
   "stakedWon": 0,
   "units": null,
   "roi": null,
   "vsMarket": {
    "n": 0,
    "modelBrier": null,
    "marketBrier": null,
    "modelLogLoss": null,
    "marketLogLoss": null
   },
   "clv": {
    "n": 0,
    "beat": 0,
    "rate": null,
    "moveN": 0,
    "move": null
   }
  }
 ],
 "byPropType": [
  {
   "key": "nhl:ppp",
   "label": "NHL · Power-play points",
   "n": 13,
   "won": 10,
   "lost": 3,
   "push": 0,
   "void": 0,
   "tier": "early",
   "rate": null,
   "ci": null,
   "said": null,
   "gap": null,
   "staked": 13,
   "stakedWon": 10,
   "units": null,
   "roi": null,
   "vsMarket": {
    "n": 13,
    "modelBrier": 0.178,
    "marketBrier": 0.193,
    "modelLogLoss": 0.541,
    "marketLogLoss": 0.577
   },
   "clv": {
    "n": 6,
    "beat": 0,
    "rate": 0.0,
    "moveN": 13,
    "move": -0.323
   }
  }
 ],
 "reliability": [
  {
   "label": "60–69%",
   "lo": 0.6,
   "hi": 0.7,
   "n": 35,
   "won": 19,
   "said": 0.66,
   "rate": 0.543,
   "ci": [
    0.382,
    0.695
   ],
   "few": false
  }
 ],
 "unitsOverTime": [
  {
   "date": "2026-12-06",
   "n": 12,
   "won": 7,
   "staked": 0,
   "units": 0.0,
   "cumN": 132,
   "cumWon": 83,
   "cumStaked": 75,
   "cumUnits": -6.4659
  },
  {
   "date": "2026-12-07",
   "n": 1,
   "won": 1,
   "staked": 0,
   "units": 0.0,
   "cumN": 133,
   "cumWon": 84,
   "cumStaked": 75,
   "cumUnits": -6.4659
  }
 ]
}
```

## Charting notes

- Plot `rate` with its `ci` as a range bar; draw nothing for `null`. Say "n = …" beside every bar or dot.
- For `reliability`, the diagonal is `said = rate`; `flKit.reliability` already draws it from these fields.
- For units over time, plot `cumUnits` against `date`, and give `cumStaked` beside it so the reader knows how many picks the line covers.
