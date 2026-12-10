# Prop type record API: `/api/stats/props`

How each prop type has done on the graded record, so the Lab and Predictions can show "how this prop type has done"
beside a prop. Owned by the Model thread (`recordstats.prop_types`). Same counting rules and arithmetic as
`/api/record/stats` (see `docs/api-record-stats.md`), cached for a minute, answered from memory.

```
GET /api/stats/props?days=0|7|30|90|365&sport=nba|wnba|nfl|nhl|mlb|soccer
```

`days=0` (default) is all time (the props record keeps 120 days). `sport` is optional.

## Rules

- Graded hits and misses whose start has passed. Push and void are counted apart; test picks never count.
- `n`, `won`, `lost`, `push`, `void`, `staked` are always present. Under 25 graded (`tier: "early"`), `rate`, `ci`,
  `said`, `gap`, `units`, `roi`, `marketSaid` and `vsMarketPts` are `null`: show "6 of 14 won" and "Early sample", not a rate.
- Units: 1 unit a pick at the book's saved price, else at the market's no-vig chance.

## Fields

| Field | What it is |
|---|---|
| `totals` | every graded prop in the window, as one row |
| `types[]` | one row per sport and stat, most graded first |
| `types[].key` | `sport:stat`, e.g. `nba:pts`, `nhl:goals` (the same `sport` and `k` as a prop on the board) |
| `types[].label` | e.g. `NBA · Points` |
| `types[].n`, `won`, `lost`, `rate`, `ci` | graded picks, hits, misses, hit rate and its 95% range |
| `types[].units`, `roi`, `staked` | units won or lost at 1 unit a pick, per pick, and how many picks had a price |
| `types[].said` | our average chance on those picks; `gap` = rate − said, in points |
| `types[].marketSaid`, `marketN` | the market's average no-vig chance on the same picks, and how many had one |
| `types[].vsMarketPts` | hit rate − the market's average chance, in points: did our picks of this type beat the price |
| `types[].vsMarket` | Brier and log loss of our chance and the market's, with `n` |
| `types[].ranked`, `why` | `false` with the reason when the board doesn't rank this type (`market.js` UNRANKED, e.g. NHL goals) |
| `types[].sides[]` | the same row for `over` and `under` apart (only sides with picks) |

## Per market: `markets[]` (msg-21)

One row per sport, stat and line bucket (`0.5`, `1.5`, `2.5–4.5`, `5.5–9.5`, `10–19.5`, `20+`), most graded first. Unlike
`types[]`, the hit rate and units are always given, with `smallSample: true` under 30 graded picks: label it "Small sample".

| Field | What it is |
|---|---|
| `key`, `sport`, `stat`, `line`, `label` | e.g. `nhl:sog:0.5`, `NHL · Shots on goal 0.5` |
| `n`, `won`, `lost`, `rate`, `ci` | graded picks, hits, misses, hit rate and its 95% range |
| `units`, `roi`, `staked` | 1 unit a pick at the saved price |
| `said`, `marketSaid` | our average chance and the market's on the same picks |
| `smallSample` | `true` under 30 graded (top-level `smallSample` gives the cut) |
| `minEdge`, `minEdgeFrom` | the minimum raw edge this market needs to be recommended (`market.js MIN_EDGE`) and which level set it |
| `recommended` | the same figures for the props that cleared the minimum when published (`rec: true`); `null` when none of the market's props carry the mark (everything published before Dec 9, 2026) |
| `ranked` | `false` for a type the board doesn't rank (NHL goals) |

Top-level `minEdge` says when the minimums were last fitted and on how many graded picks.

## `backtest`

The last 30 days of graded props under the old rules and the new (msg-21), from `reports/props-thresholds-latest.json`
(`tools/props_record.py --out reports`, with its own `generated` date): `rows[]` (every graded prop, old, new: `n`,
`won`, `units`, `roi`), `table` (the minimums), and `heldOut` (minimums fitted on the older picks only, applied to the
newer). Aggregates only. `null` when the report is missing. For the "30-day backtest" summary on #/record.

Shape check: `tests/test_prop_types.py`.
