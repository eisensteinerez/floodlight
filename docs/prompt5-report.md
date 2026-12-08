# Prompt 5 report: data layer, one scheduler, honest "not ready", ops hardening

## What was decided first

**Steps 2 and 3 (server scoreboard endpoint and its flag) were skipped.** Requirement 1 says to build the server
endpoint only if server-side ESPN success on Render is at least 95%. `docs/upstream-report.md` has no Render probe
results yet (the owner's probe has not been run there), so there is no evidence either way. Only the front-end parts
were done. The browser still reads the scoreboards straight from ESPN, as before.

**render.yaml already says `plan: starter`**, so it was not changed.

## What changed

| Section | Commit | What |
|---|---|---|
| 5.4 data client | cb11398 | `flData.get(url, {ttl, stale, key, route})` in core.js: an expiry per URL, the last answer while a new one loads (stale-while-revalidate), one request shared by every caller, failures never cached, at most 400 entries (oldest dropped), route-bound requests aborted on a page change. `fetchJSON` retries now wait with full-jitter backoff. |
| 5.5 scheduler | cb11398, 5229fb2 | `flSchedule.every(name, ms, fn, {hidden, backoff, focus})`: pauses while the tab is hidden and runs once when it is seen again, backs off 2x/4x/8x (cap 30 min) after a failure. Timers moved in soccer.js, alerts.js, home.js, predictions.js, live.js and matchcentre.js. `/api/version` every 5 minutes and on focus (was every 30 s). `cj()` keeps answers 10 minutes instead of for the whole session. |
| 5.6 honest "not ready" | 2198646 | The five predictors answer `{ready: false, reason}` with reason `loading`, `standings-failed`, `team-missing` or `no-inputs`. The pages show **"Not enough data to predict yet."** with the reason, never a probability. A failed table is remembered as failed (soccer asks again after 5 minutes). |
| 5.7 "as of" | c166b9d | Added only where a view had no time: the soccer score list ("Scores as of 7:41 PM", today only, moves only when a scoreboard answered), the football and baseball Kalshi panes, and the basketball and hockey sportsbook panes. Prop Explorer ("checked"), Predictions ("Updated") and Compare sportsbooks already had one, so they were left alone. |
| 5.8 ops | 6d07035 | `/api/grading/status` adds `runs.server`, `runs.github` and `backup.at` (times only; every old field kept). Trust and data has a Grading card: last grading run, the server's backup grader, the last record backup. Data monitoring adds `grading_late`: picks waiting and no grading run for 3 hours raises the existing owner alert. |

### Fallbacks kept on purpose (requirement 6)

- **Soccer:** a competition with no table at all (a cup) still predicts from form and the market, and the key factors
  say "There is no table for this competition" in words. It is "not ready" when neither form nor a market is there.
- **Basketball and hockey:** a game the market prices still predicts when a table row is missing (market-led).
- **Football:** `base: 'record'` (win-loss records from the scoreboard) is kept. `base: 'none'` with no market and no
  ESPN forecast is now "not ready".
- **Baseball:** `base: 'none'` with a Kalshi or bookmaker price is kept, and the reasons say it leans on the market.
  Without one it is "not ready".

## Measurements

**Idle tab, soccer, 10 minutes on a fake clock** (same script on main and on this branch):

| | Before (main) | After |
|---|---|---|
| Requests in 10 idle minutes | 195 | 177 |
| `/api/version` | 20 | 2 |
| Busiest address | `/api/version`, 20 | ESPN soccer "all" scoreboard, 8 |
| Requests while hidden, 10 minutes | 0 | 0 |

Every address is asked at most once a minute. The hidden-tab count was already 0 under the fake clock before this
change, so that part is now enforced by one rule instead of each timer's own check.

**Memory, short local load test** (2,160 requests, 12 at a time, over the page, the bundles and 13 API paths):

| | Start | Peak | Settled |
|---|---|---|---|
| Before (main) | 57 MB | 74 MB | 74 MB |
| After | 55 MB | 85 MB | 78 MB |

Both stay far under 400 MB. This ran on this machine, not on Render, and outside feeds are blocked here, so the
heavy upstream paths (Transfermarkt pages, AI forecasts) failed fast instead of holding memory. A run on Render is
still worth doing once.

## Tests

- New: `tests/data_client.test.js` (11: cache expiry, stale-while-revalidate, shared requests, LRU, abort on route
  change, scheduler pause, catch-up and backoff), `tests/test_grading_ops.py` (3: status fields, 3-hour rule, restart
  grace), `tests/ui_dec8/p5_data.test.js` (3: every ready:false path of the five predictors and the kept fallbacks;
  idle and hidden tab requests; the score list's "as of" at 1280 and 390 with no overflow).
- Existing: every suite passes: pytest 298, 9 Node suites, and the browser suites p4 9, p3 4, p2 8, a11y 16, lab 16,
  daily 9, growth 15, u1 20, u2 13, u3 11, u4 17, u5 13, u6 9, u7 12, u8 11.
- The Prompt 3 prediction pins are unchanged.

## Open

- Render probe results are still needed to decide on the server scoreboard (steps 2 and 3).
- Run the memory check once on Render.
