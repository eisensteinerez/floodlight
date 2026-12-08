# Prompt 3 report: shared helpers, one judge(), one Hot rule, a quieter error path

Dec 8, 2026. No model maths and no displayed number changed. The characterization tests were pinned before the refactor and pass unchanged after it:
- `tests/core.test.js` with `tests/core_pins.json`
- `tests/ui_dec8/p3_parity.test.js` with `tests/predict_pins.json`

## Duplicates removed

| Helper | Before | After |
|---|---|---|
| `esc()` | 52 copies (50 scripts, index.html, lab.html) | 1, `flCore.esc` in core.js |
| `judge()` (props meter) | 2: meter.js and lab.html | 1, `flMeter.judge`. The Lab maps its state through `meterOf()`. `fair` and `notes` were added to the result; no existing field changed. |
| `erf` / `Phi` | 4: meter.js, parlaycore.js, whatif.js, lab.html | 1, `flCore.erf` / `flCore.Phi` |
| Poisson | 5: index.html `pois`, hockey.js `hkPois`, whatif.js `pois`, meter.js and lab.html `poisCdf`, parlaycore.js `pois` (a vector) | `flCore.poisPmf`, `poisCdf`, `poisDist`. The old names stay as aliases. |
| `pct()` (a chance as a whole percent) | 9 copies | `flCore.pct`, with `{ label, dp }` for propx.js and datastatus.js |
| `clamp(v, lo, hi)` | parlaycore.js | `flCore.clamp` |
| JSON fetch wrappers | 12 in 10 files (dates, datastatus, propx, labtools, transfers ×2, history, predictions, edge, home, parlaycore ×2) | `flCore.fetchJSON`. Each keeps its own timeout, error wording and leniency. |
| Hot rule | `market.js hotRead` and `markets.py is_hot` with their own numbers | Same thresholds in both, held by a parity test on the same games |

Search results now: `const esc =` and `const erf` appear once each, in core.js. `function judge(` appears once, in meter.js. lab.html no longer defines judge.

## Behaviour differences found (kept, not merged)

- **football.js `phi` and basketball.js `bbPhi`** use a different normal approximation (Zelen and Severo 26.2.17) from `flCore.Phi` (erf, Abramowitz and Stegun 7.1.26). Swapping them would move football and basketball percentages in the third decimal, so they stay as they are.
- **ufc.js and research.js `pct`** are a different function under the same name (wins over fights, a bar width), so they stay local.
- **heat.js `clamp(v)`** rounds to 0–100, so it stays local.
- **fetchJSON timeouts cancel the request.** The old `Promise.race` wrappers let it run on. The error text is the same, and it now carries `.status = 0`. The fetch watch in states.js ignores cancelled requests, so no "Some data delayed" notice appears for them.
- The `.status` style wrappers (dates, home, parlaycore `getJ`) now read the error body before throwing. The message is still the bare status.

## Bugs found while consolidating

- 🔴 → 🟢 **Tennis player search** said "No tennis players match" when the search request failed. It now says the search didn't answer, with Try again. (Prompt 3 asks for the "couldn't load / Try again" state where a catch hid a failure.)
- 🔴 → 🟢 **Opening a baseball game** from a schedule or game log did nothing when the request failed. It now shows a toast.
- 🟠 **`tests/markets_feed.test.js`** loads page scripts without core.js. It was fixed in its own commit once meter.js needed the shared helpers.
- 🟠 Open: **edge.js `flBoardFetch`** (the U2 board fetch) still has its own path. It wasn't merged, because states.js owns its retries.

## One Hot rule (decision)

The client always works Hot out from the games when it has them (`market.js hotRead`). Without games it takes the server's flag (`markets.py is_hot`).

Both use 7 of 10, 3 of 5 and at least 8 games. `tests/core.test.js` runs both on the same seven boundary cases: exactly 7 of 10, 6 of 10, 7 of 10 but 2 of 5, 8 games, 7 games, pushes, and an under. It also checks that the three constants match. A change to one side without the other fails the test, which keeps PR 76's "one rule everywhere".

## Errors

`flLog(scope, err)` in core.js:
- prints to the console on localhost
- keeps the last 50 errors (`flCore.logs()`)
- sends a count per scope, never the message, with the usage statistics as `client_error`, at most once a minute. It goes through `flTrack`, so it is never sent when statistics are off or the browser asks not to be tracked.
- The server keeps only the scope name (`analytics.py`).

Empty catch blocks went from 230 (the pack's count was about 172; this one includes index.html and lab.html) to 0:
- 125 now say why nothing can be done:
  - storage blocked: 66
  - usage statistics: 16
  - not JSON: 14
  - focus or caret: 9
  - frame messages: 8
  - the address bar: 6
  - the browser refused: 6
- 105 keep the error with `flLog`.

In the eight worst files (tennis, settings, onboard, hockey, auth, basketball, baseball, analytics), each catch now either explains itself or logs.

## Lab meter: same numbers in all three places

For the fixed player (Points, line 27.5), the meter reads p = 0.5355, projection 27.31, fair 27.5, with the venue note (−0.67).
It reads exactly that, before and after, at `/lab`, inside the site's Lab frame and in a Discord-style embed (`frame_id`, `channel_id`, `instance_id`).
Shots: `docs/ux-dec8/after/p3-lab-*.png`.
