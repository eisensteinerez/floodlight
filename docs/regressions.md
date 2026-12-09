# Regression sweeps

Run after every few merges into main: `node tests/audit/sweep.js <out dir>` (local server, signed out, ESPN stub off so
real upstream failures show). It opens every route at 1440 and 390 and records console errors, failed requests (status
400+ or no answer), skeletons still showing after 8 s, first contentful paint, sideways overflow and the "can't find
that page" screen. Data and runtime bugs are fixed in the Main thread; UI issues go to the thread that owns the page.

Routes: Home (`/` and `#/`), `#/lab`, `#/lab/explorer`, `#/lab/props`, `#/lab/compare`, `#/lab/matchup`, `#/lab/trends`,
`#/lab/streaks`, `#/lab/matchups`, `#/lab/splits`, `#/predictions`, the track record, History, Soccer, every sport hub
(football, basketball, baseball, hockey, tennis, UFC, boxing, college football, college basketball), a player page
(`#/go/` LeBron James) and a match page (an NBA game sheet).

## Dec 9, 2026 (main at v1.46)

52 page loads, two widths. No sideways overflow anywhere, no "can't find that page", first paint 28 to 152 ms locally.

| Found | Kind | Where | Status |
|---|---|---|---|
| Every market board took about 8 s while ESPN's schedule was unreachable: each request read twelve failing days one after another | Runtime | `markets.py` `_schedule`, `espn_schedule` | 🟢 Fixed: days read at once, a failed read is not retried for 60 s. Board 8 s → 2.2 s cold, 0.55 s warm |
| Lab home skeleton counts (`.lh-n`) on `#/lab` and `#/lab/matchup` past 8 s | UI, caused by the slow board above | Lab Core | 🟢 Gone with the board fix. Filed: the count still waits on the slowest board with no 8 s cap |
| `#/lab/trends` results stayed `aria-busy` past 8 s | UI, caused by the slow board above | Lab Trends | 🟢 Gone with the board fix. Filed for the same 8 s cap |
| `#/predictions`: 32 skeletons (20 on a phone) past 8 s while "Checking 1 source…" waited on the WNBA board | UI | Predictions | 🟢 Gone with the board fix. Filed: the page waits on the slowest board, so one slow source still holds every card |
| `GET /api/lab/pool?sport=all` answered 404 on every `#/lab` and `#/lab/matchup` visit | Runtime | `labtrends.js` tile counts | 🟢 Fixed: All sports shows Open, the pool is asked per sport (`tests/ui_dec8/s9_lab_pool_all.test.js`) |
| 502 on `/api/tn/day`, `/api/bb/day`, `/api/hk/day`, `/api/bsb/*`, `/api/kalshi/events`, `/api/fm/league`, `/api/tm/transfers` | Sandbox only | upstream hosts not reachable from the test machine | Not a site bug. Live checks need Erez |

## Props logging since the Nov 24 gap (checked Dec 9)

From the site grader's log (`grade-site.yml`, last successful run each day, UTC), the props record's counts:

| Day | Props in the record |
|---|---|
| Nov 23 | 76 published |
| Nov 24 to Dec 8 | the same 76, all graded (43 won, 32 lost, 1 void): **nothing new logged for 15 days** |
| Dec 9, 05:38 | 136: 60 new (37 published, 23 started) |

Logging did not continue after Nov 24. It resumed on the evening of Dec 8 ET, after the schedule fixes (ESPN date
ranges, PR 137 and PR 144) let the boards list open lines again. The missing days can't be filled in: a prop counts only
if the page showed it before the game. `health.watch` now raises "logging:props" when nothing new is recorded for 30
hours after logging in the last two weeks.

The Prop Board keeps its lines when reads fail: `tests/ui_dec8/s11_prop_board_last_good.test.js` (a good read, then 502s:
the three lines stay after a forced re-read and on the next visit).

## Search and stale tests (Dec 9)

| Found | Kind | Status |
|---|---|---|
| "Lakers" listed Lakers FC above the Los Angeles Lakers on Soccer and Hockey | Search ranking | 🟢 Fixed: a nickname typed whole counts as exact (`s12_search_exact_first`, 8 pages at 1440 and 390) |
| The Soccer chip never read FotMob (Israeli league) when arriving from another sport: `pushState` fires no `hashchange` | Runtime | 🟢 Fixed: `fl:address` from `routes.js`, plus `popstate` (`s3_player_url_requests`) |
| `r5_search_profile` failed 4 cases on main: it expected `#/go/` player addresses | Stale test | 🟢 Accepts `#/player/soccer/<name>-<id>` |
| `u2_states` "Some data delayed" case failed on main: the notice is now page-scoped | Stale test | 🟢 Runs on `#/basketball` |
| `u4_board_record` failed 3 cases on main | Stale test (Predictions) | 🟠 Fixed on the Predictions branch (19/0 there) |
| `u7_mobile` bottom-bar size failed 1 case on main | UI | 🟠 To check with the owner of the bottom bar |
