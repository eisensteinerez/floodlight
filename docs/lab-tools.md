# Lab Tools: Compare, Watchlist, Slip Builder

Three Lab pages for what a member keeps while researching, and the pieces every Lab page shares to reach them.
Research only: no bet placement, no payouts, no odds promises, no AI text, no new data sources.

| Address | What it shows | Where the numbers come from |
|---|---|---|
| `#/lab/compare` | 2 to 4 players on one stat. One table (line, our lean, L5, L10, L20, H2H, season, average and median against the line, home, away, minutes, streak, DvP rank when `window.flLabDvp` exists), the best value in each row marked, and one chart of their game logs laid over each other | `/api/lab/player` game logs; tonight's line and lean from the verified feed (`flMarkets.open`) |
| `#/lab/compare?sport=nba&stat=pts&p=Name\|Name` | the same, shareable ("Copy link") | |
| `#/lab/watchlist` | starred players and props, tonight's open lines for each, and what changed since the last visit: new line, line move, line taken down, injury status | verified feed, `injuries.js` |
| `#/lab/slip` | research slip: each leg's L10 and season rate against the line added, on the side chosen; for legs that share games (same player, or teammates) how often all hit together, with n, against what unrelated legs would give (correlation bonus or warning chip); the whole slip as each group's past rate multiplied | `/api/lab/player` game logs |

Rules every page follows: a rate is hidden when fewer than 5 games stand behind it (only n is shown, L5 excepted);
n is always shown; pushes are left out; a skeleton gives way to a "Try again" state after 8 seconds.

## Files

- `labacts.js` (eager, `pages` bundle): what is kept, the quick actions, the Lab dock, the glossary drawer, keyboard
  shortcuts help and the first-visit tour. `window.flLabActs` and `window.flLabActions`.
- `labdesk.js` (lazy, `labpage` bundle, after `labpage.js`): the three pages. They register with the Lab's sub-page
  registry (`window.flLabSub.add`, docs/lab-spec.md section 5) when it exists, and otherwise as pages of their own that
  keep the `#/lab/<key>` address.
- Styles: `pages.css` (Lab Tools sections, classes `la-*` and `ld-*`). Series colours: `--ld-s1` to `--ld-s4` in `tokens.css`.
- Tests: `tests/labtools.test.js` (CI).

## For other Lab pages

```js
// the four quick actions on any line: Compare, Watch, Add to slip, Copy link
flLabActs.html(market)                                  // all four
flLabActs.html(market, { only: ['watch', 'slip'], size: 'sm' })
// or call them from your own buttons (a verified market or any { sport, name, k, label, line, side })
flLabActions.compare(p); flLabActions.watch(p); flLabActions.slip(p); flLabActions.link(p)
flLabActions.has(p)   // -> { compare, watch, slip } for aria-pressed
// a focused row or card that contains an flLabActs.html group answers c, w, s and l
// list your own shortcuts in the "?" help
flLabActs.keys.add({ keys: ['j', 'k'], what: 'Move between rows', where: 'Prop Board' })
// open the glossary at a term: any element with data-lagloss="l10" (or call flLabActs.glossary('l10'))
flLabActs.term('dvp')   // -> { name, short, long } for a tooltip
```

Terms: `line`, `hit`, `l10`, `n`, `h2h`, `dvp`, `avg`, `streak`, `lean`, `conf`, `edge`, `clv`, `move`, `joint`, `corr`.

Events: `fl:labstash` `{ what: 'watch' | 'slip' | 'compare' }` after any change.

## Storage

| What | This browser | The account (`/api/me/prefs`) |
|---|---|---|
| Watchlist | `fl.labWatch` | `labWatch` (up to 150) |
| Slip | `fl.labSlip` | `labSlip` (up to 12 legs) |
| Compare set | `fl.labCompare` | not synced |
| Removed items (so an account copy doesn't bring them back) | `fl.labGone`, 60 days | |
| Tour seen | `fl.labTour` | |

On sign-in the two copies merge, newest of each item wins.
