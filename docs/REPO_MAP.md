# FloodLight repo map

A read-only survey of `eisensteinerez/floodlight` at `main` 0d58e75 (2026-12-04), written 2026-12-08 before any
refactoring. Nothing else in the repository was changed to produce it. Line numbers refer to that commit.

## 1. Layout

The repository is flat: 142 files at the top level, plus three folders. Tracked files total about 5.9 MB.

| Group | Count | Size |
|---|---|---|
| Front-end JS (`*.js` at the root) | 80 | 2.8 MB |
| Back-end Python (`*.py` at the root) | 43 | 1.1 MB |
| CSS | 7 | 0.73 MB |
| HTML (`index.html`, `lab.html`, `offline.html`) | 3 | 0.61 MB |
| `tests/` | 31 | 452 KB |
| `icons/`, `.github/` | 4 + 2 | 32 KB + 16 KB |

Folders, two levels deep:

```
.github/  (16K)
  workflows/grade-picks.yml      3.5K
  workflows/grade-site.yml       2.5K
icons/  (32K)
  apple-touch-icon.png           2.8K
  icon-192.png                   3.0K
  icon-512.png                   9.1K
  maskable-512.png               7.5K
tests/  (452K)
  correlation.test.js            6.7K
  espn_fake.py                   13K
  labcore.test.js                14K
  market.test.js                 16K
  markets_feed.test.js           17K
  parlay_relate.test.js          8.5K
  posts.py                       27K
  predict_live.py                1.4K
  record_widget.test.js          7.3K
  test_account_security.py       4.8K
  test_accounts_billing.py       19K
  test_grade_corrections.py      3.6K
  test_grading_flow.py           11K
  test_groups.py                 5.5K
  test_growth.py                 15K
  test_incidents.py              1.9K
  test_labshare.py               2.1K
  test_markets.py                21K
  test_moves.py                  13K
  test_parlays.py                7.5K
  test_picks.py                  26K
  test_players.py                17K
  test_propbook.py               4.1K
  test_ratelimit.py              1.4K
  test_receipts.py               8.1K
  test_subscriptions.py          14K
  test_teamcheck.py              3.7K
  ui_a11y.test.js                21K
  ui_daily.test.js               15K
  ui_growth.test.js              19K
  ui_lab.test.js                 36K
  ui_stub.js                     6.8K
```

Every top-level file, largest first:

```
index.html                   468.1 KB    shell.js                      27.9 KB    labfight.py                   10.3 KB
pages.css                    308.9 KB    live.js                       27.3 KB    baseball_banana.py            10.0 KB
stadium-wide.webp            238.0 KB    statfx.js                     26.7 KB    ufcdata.py                     9.9 KB
server.py                    183.6 KB    market.js                     26.5 KB    pages.js                       9.7 KB
research.js                  156.1 KB    tennis.py                     25.0 KB    markets.js                     9.7 KB
baseball.js                  146.2 KB    fighter.js                    24.7 KB    share.js                       9.5 KB
theme.css                    127.6 KB    pick_grade.py                 24.0 KB    admin.js                       9.5 KB
lab.html                     126.8 KB    labcore.js                    23.8 KB    sportfx.js                     9.3 KB
arena.css                    117.3 KB    landing.js                    23.7 KB    referrals.js                   9.3 KB
hockey.js                    116.1 KB    record.js                     23.0 KB    players.js                     8.7 KB
basketball.js                112.6 KB    guide.js                      22.6 KB    predfilter.js                  8.5 KB
predictions.js               101.2 KB    players.py                    22.6 KB    schedule.js                    8.4 KB
football.js                   99.4 KB    whatif.js                     22.3 KB    referrals.py                   8.4 KB
home.js                       97.0 KB    moves_parse.py                21.8 KB    overlay.js                     8.0 KB
themes.css                    96.7 KB    me.js                         21.7 KB    support.py                     7.7 KB
tennis.js                     85.0 KB    compete.js                    21.7 KB    broadcast.js                   7.6 KB
discord_bot.py                84.7 KB    legal.js                      21.1 KB    dates.js                       7.3 KB
parlays.js                    81.9 KB    tokens.css                    21.0 KB    dfs.py                         7.2 KB
labpage.js                    79.1 KB    propbook.py                   20.9 KB    recent.js                      6.9 KB
labtools.js                   78.3 KB    baseball.py                   20.9 KB    linehist.py                    6.6 KB
parlaycore.js                 76.0 KB    accounts.py                   20.1 KB    marketfeed.js                  6.4 KB
matchcentre.js                70.9 KB    owner.js                      19.6 KB    corrections.py                 6.2 KB
transfers.js                  69.9 KB    support.js                    19.5 KB    labshare.py                    6.0 KB
forecaster.py                 63.2 KB    groups.py                     19.1 KB    fx.js                          5.9 KB
ufc.js                        61.3 KB    analytics.py                  17.3 KB    analytics.js                   5.5 KB
propx.js                      57.1 KB    pricing.js                    17.2 KB    site_grader.py                 5.1 KB
search.js                     55.8 KB    hockey.py                     16.6 KB    plan.js                        4.9 KB
stadium-pitch.webp            53.4 KB    health.py                     16.2 KB    plans.json                     4.8 KB
billing.py                    51.0 KB    auth.js                       16.0 KB    ownerstats.py                  4.5 KB
history.js                    48.4 KB    record.py                     15.6 KB    status.js                      4.0 KB
profile.js                    46.5 KB    forecast.js                   15.2 KB    meter.js                       4.0 KB
markets.py                    42.1 KB    README.md                     14.9 KB    morph.js                       3.5 KB
baseball_asia.py              42.0 KB    access.js                     14.6 KB    ratelimit.py                   3.5 KB
onboard.js                    40.8 KB    inbox.js                      13.6 KB    sw.js                          3.5 KB
pick_tracker.py               40.4 KB    books.js                      13.4 KB    teamcheck.py                   3.2 KB
alerts.js                     40.1 KB    entitlements.py               12.9 KB    storage.py                     3.0 KB
members.js                    39.8 KB    gradebook.py                  12.5 KB    make_icons.py                  2.9 KB
evidence.js                   39.0 KB    edge.js                       12.2 KB    CLAUDE.md                      2.4 KB
settings.js                   37.0 KB    pick_story.py                 12.0 KB    daily.py                       2.0 KB
daily.js                      35.9 KB    predict.js                    11.9 KB    fmt.js                         2.0 KB
account.js                    35.7 KB    injuries.js                   11.6 KB    offline.html                   1.4 KB
lab.py                        35.3 KB    palette.js                    11.6 KB    pwa.js                         1.2 KB
boxing.js                     34.2 KB    cards.js                      11.5 KB    manifest.webmanifest           1.1 KB
pick_parse.py                 34.2 KB    slate.js                      11.3 KB    render.yaml                    1.0 KB
odds.py                       31.8 KB    heat.js                       10.8 KB    STADIUM-PHOTOS.md            695.0 B
basketball.py                 31.7 KB    linemove.js                   10.7 KB    requirements.txt              45.0 B
datastatus.js                 31.0 KB    boxing.py                     10.5 KB
labskin.css                   29.7 KB    heat.css                      10.4 KB
```

### What is what

| Piece | Where |
|---|---|
| Front-end entry | `index.html` (5,105 lines, 468 KB). Served at `/`. |
| Second page | `lab.html` (1,176 lines), served at `/lab` and as the Discord Activity by `Handler.lab` (`server.py:2384-2390`). Loads `tokens.css`, `heat.css`, `labskin.css` and `heat.js`, `meter.js`, `market.js`, `edge.js`, `markets.js` (`lab.html:428` area). The Lab page in the app (`labpage.js`) embeds it. |
| Offline page | `offline.html` (shown by the service worker with no connection). |
| CSS, in load order | `theme.css` (`index.html:33`), `arena.css` (34), `tokens.css` (35), `heat.css` (36), `themes.css` (37), `pages.css` (38). `labskin.css` is only for `lab.html`. Fonts come from Google Fonts, chosen per theme by the inline boot script (`index.html:15-26`). |
| Back end | Python 3 standard library only: `http.server.ThreadingHTTPServer` + a `SimpleHTTPRequestHandler` subclass in `server.py` (3254 lines). No framework. Entry point `python3 server.py [port]`; `__main__` at `server.py:3186`. Dependencies (`requirements.txt`): `anthropic<1`, `pg8000`, `cryptography`. |
| Static allowlist | `PUBLIC_FILES` (`server.py:97-104`); anything else is a 404 (`server.py:3005`). All 79 scripts and 6 stylesheets in `index.html` are on it. Static files are gzipped and ETagged in memory (`server.py:3026`). |
| Database | No schema and no migrations. `storage.py` keeps each JSON file in the local cache folder and, when `DATABASE_URL` is set (Neon Postgres via `pg8000`), also in one key-value table `floodlight_kv(name, data, updated)` created on first use (`storage.py:33`). The database copy wins on start. The only "migration" is in code: `migrate_members()` (`server.py:1329`, called at 3205). |
| Durability across deploys | Render wipes the disk on each deploy. The new server pulls accounts and the grading record from the old one before opening its port: `accounts_handoff()` and `grading_handoff()` (`server.py:3201`, `3230`). |
| Service worker | `sw.js`, registered by `pwa.js:18` 1.5 s after load. Network first with a 4 s timeout, then cache; `/api/*` is never cached; navigations fall back to `/` then `offline.html`. Cache name `fl-app-1`. |
| Deployment | `render.yaml`: one Python web service, plan `starter`, build `pip install -r requirements.txt`, start `python3 server.py`, health check `/`, Python 3.12.7, secrets set in the Render dashboard (`DATABASE_URL`, `STRIPE_*`, `DISCORD_*`, `RESEND_API_KEY`, `ANTHROPIC_API_KEY`, `FLOODLIGHT_*`). Live at https://floodlight-x9sl.onrender.com. |
| CI | Two GitHub Actions workflows, both scheduled jobs, **neither runs tests or linters**: `grade-site.yml` and `grade-picks.yml` (below). |

### Front-end scripts, in load order

`index.html` has 83 `<script>` tags: 79 external, 4 inline. None has `defer` or `async`; only the last is a module.

| Lines | Scripts |
|---|---|
| 15-26 | inline `flBoot`: applies the saved theme before first paint, sets `window.FL_THEMES`, `window.flApplyTheme` |
| 1123-1127 | `auth.js`, `analytics.js`, `landing.js`, `access.js`, `plan.js` |
| 1131-1139 | inline: image error fallback |
| 1181-1193 | `overlay.js`, `players.js`, `schedule.js`, `dates.js`, `cards.js`, `predict.js`, `whatif.js`, `sportfx.js`, `fmt.js`, `admin.js`, `statfx.js`, `morph.js`, `broadcast.js` |
| 1194-5003 | inline: the soccer app (about 3,800 lines, see smell 4a) |
| 5004-5064 | `predfilter.js`, `slate.js`, `football.js`, `basketball.js`, `baseball.js`, `hockey.js`, `tennis.js`, `boxing.js`, `ufc.js`, `forecast.js`, `books.js`, `research.js`, `record.js`, `fx.js`, `heat.js`, `profile.js`, `fighter.js`, `meter.js`, `market.js`, `labcore.js`, `edge.js`, `markets.js`, `marketfeed.js`, `pages.js`, `pricing.js`, `account.js`, `legal.js`, `shell.js`, `recent.js`, `home.js`, `live.js`, `linemove.js`, `share.js`, `inbox.js`, `alerts.js`, `matchcentre.js`, `labpage.js`, `labtools.js`, `propx.js`, `injuries.js`, `evidence.js`, `predictions.js`, `history.js`, `parlaycore.js`, `parlays.js`, `transfers.js`, `members.js`, `palette.js`, `settings.js`, `onboard.js`, `me.js`, `guide.js`, `search.js`, `datastatus.js`, `support.js`, `referrals.js`, `owner.js`, `status.js`, `daily.js`, `compete.js`, `pwa.js` |
| 5065-5103 | inline module: `window.claudePredict`, which lazy-loads the Anthropic SDK from jsDelivr and calls the API with the viewer's own key |

The only root `.js` file not loaded by `index.html` is `sw.js`.

### Jobs and schedulers

All server jobs are daemon threads started from `server.py`'s `__main__` or a module's `setup()`. There is no cron
inside the app, no queue and no separate worker process.

| Job | Where | What it does |
|---|---|---|
| Forecast job | `forecaster.py:86-87` (`forecast-scheduler`, `forecast-worker`) | Builds and refreshes match forecasts on a schedule, optional Claude news check |
| Prediction grading (matches) | `record.py:43` (`record`) | Locks each tracked match's last forecast at kick-off and grades it at full time |
| Prediction grading (props) | `propbook.py:59` (`propbook`) | Locks published props, checks closing lines, grades them |
| Grading restore | `server.py:3231` (`grading-restore`) | Restores the record after a deploy |
| Private competitions | `groups.py:50` (`groups`) | Grades group picks |
| Discord pick channels | `pick_tracker.py:837` (`pick-tracker`) | Server fallback for the Discord grader (posts if GitHub hasn't by minute 40) |
| Discord bot | `discord_bot.py:64`, `66` | Registers slash commands; daily digest |
| Data health | `health.py:58` (`health`) | Probes sources, opens and resolves incidents |
| Upkeep | `server.py:1880` (`growth-upkeep`), `3208` (`memory-guard`), `3228` (`player-upkeep`), `3229` (`market-watch`) | Usage numbers, cache trimming under 512 MB, rosters, market checks |
| Other | `players.py:266`, `baseball_asia.py:345`, `854`, `linehist.py:175` | Roster refresh, Asian baseball prewarm, line-history saves |
| GitHub: site grader | `.github/workflows/grade-site.yml` | Runs `site_grader.py` at :17 and :47 every hour and on every push to `main`; keeps the encrypted record on the `record-data` branch and hands it to the new server after a deploy |
| GitHub: pick grader | `.github/workflows/grade-picks.yml` | Runs `pick_tracker.py` at 12:30 AM and 8:00 AM Eastern; keeps its record on the `pick-data` branch |

## 2. Running, deploying and testing

**Locally:** `python3 server.py` serves http://localhost:8642 (default from `server.py:77`). `CLAUDE.md` asks for
`python3 server.py 8650` as the one preview port. Locally the site is not gated (no login), because `GATED` needs
`PORT` or `RENDER` in the environment (`server.py:79-83`). `--lan` also listens on the Wi-Fi address. No build step.

**Deploy:** Render Blueprint from `render.yaml`. A push to `main` starts a deploy (the `grade-site.yml` push trigger
is built around that). There is no build, bundle or minify step: the files in the repo are the files served.

**Tests:** there is no test runner config, no `package.json` and no CI for tests. Each file says how to run it.

| Suite | Command | Result on 2026-12-08 |
|---|---|---|
| Python (17 files) | `python3 -m pytest tests -q` | **259 passed**, 2 warnings (invalid escape `\s` at `server.py:409`), 5.2 s |
| Python script-style | `python3 tests/test_labshare.py` (pytest collects 0 tests from it) | **all checks passed** |
| Node unit (6 files) | `node tests/<name>.test.js` for correlation, labcore, market, markets_feed, parlay_relate, record_widget | **127 passed** (10 + 27 + 37 + 13 + 27 + 13) |
| Browser, Playwright (4 files, stubbed feeds in `ui_stub.js`) | `node tests/ui_a11y.test.js`, `ui_daily`, `ui_growth`, `ui_lab` | **56 passed** (16 + 9 + 15 + 16), about 8 minutes; `ui_daily` skipped one sub-check ("no stand-in lines in this run") |
| Live check | `python3 tests/predict_live.py` | Not run: needs the internet and real ESPN |

Python 3.13.18 and Node 22 were used. `pg8000` and `anthropic` were not installed and no test needed them.
Side effect: some tests write to the repo's own `.floodlight-cache/` (analytics, groups, health, markets and others)
rather than a temp folder. It's gitignored; I deleted it after the run.

**Linters and type checkers:** none are configured (no ESLint, Prettier, ruff, flake8, mypy, `tsconfig` or `jsconfig`).
For a baseline only, with default or core rules and no repo changes:

| Tool | Result |
|---|---|
| `node --check` on all 80 JS files | all parse |
| `python3 -m py_compile *.py` | all compile; one `SyntaxWarning` at `server.py:409` |
| ESLint 10, core rules only | 181 `no-empty`, 63 unused variables (warn), 7 `no-sparse-arrays` (`home.js:249`, `521`, `predictions.js:126`, `propx.js:70`, `95`, `96`, `365`), 1 duplicate key `trophy` at `shell.js:48` |
| ruff, defaults (`--isolated --select E4,E7,E9,F`) | 162 findings: mostly style (66 lambda assignments, 46 ambiguous names, 29 semicolons), 8 unused imports, 6 unused variables, 1 repeated dict key `"rushyd"` (`pick_parse.py:138`) and **1 undefined name** |
| mypy (`--ignore-missing-imports`) | 77 errors in 32 files |

**Real bug found by the linters:** `discord_bot.py:1101` uses `sport`, which isn't defined in `soccer_lineup(team)`
(it's a local of `cmd_lineup` at line 1078). `/lineup` for soccer, the default sport, will raise `NameError`. Not fixed here.

## 3. Architecture in 15 lines

1. One Python process (`server.py`) serves the static files and every `/api/*` route; no framework, no bundler.
2. The browser gets most live sports data **directly** from third parties: ESPN (`site.api.espn.com`,
   `site.web.api.espn.com`, `sports.core.api.espn.com`), MLB Stats API (`statsapi.mlb.com`), TheSportsDB, plus
   images from ESPN, MLB, FotMob, Transfermarkt, NHL and Wikimedia CDNs, and Google Fonts. The Anthropic SDK (jsDelivr) is called with the viewer's own key.
3. Sources a browser can't reach go through the server: `/api/kalshi`, `/api/odds` (FanDuel, DraftKings via ESPN,
   Polymarket), `/api/tm` (Transfermarkt), `/api/fm` (FotMob), `/api/bb`, `/api/bsb`, `/api/hk`, `/api/tn` (Flashscore),
   `/api/ufc`, `/api/box`, `/api/props`, `/api/dfs` (PrizePicks, Sleeper), `/api/img`.
4. App data is also server-side: `/api/forecast`, `/api/record`, `/api/picks`, `/api/grading`, `/api/lab`, `/api/markets`,
   `/api/players`, `/api/parlays`, `/api/groups`, `/api/daily`, `/api/health`, `/api/boards`, `/api/plans`, `/api/billing`, `/api/me/*`, `/api/admin/*`, `/api/auth/*`.
5. Gating: `GATED = HOSTED and FLOODLIGHT_OPEN != "1"` (`server.py:83`). When gated, every `/api/*` returns 401 without a
   session cookie (`server.py:2720-2722`), except routes answered before that check (`/api/plans`, `/api/grading/*`,
   `/api/boards/shared`, `/api/picks/state`, `/api/lab/*` with its own pass) and `/api/version`, `/api/me`, `/api/invite`, and a member's switched-off service returns 403 (`service_for` / `has`, `server.py:1260`).
6. In the browser, `access.js` hides the page (`html.fl-gating`), calls `/api/me` (`access.js:177`), sets
   `window.FL_GATED` from `gated` (`access.js:178`) and either shows the login wall or `window.flAccess.has(service)`.
7. Static files are not gated, only allowlisted (`PUBLIC_FILES`), so all JS is downloadable signed-out.
8. Global state lives in `const S` in the inline script (`index.html:1222`), exposed as `window.S` (`index.html:1226`).
9. Many other script files also read bare globals from that inline script (`S`, `cj`, `getJSON`, `LG`, `esc`, `pct`, `closeSheet`, `adoptUser`),
   relying on load order and on top-level `const` being shared across classic scripts.
10. Each other file is an IIFE that exports one `window.fl*` object; 88 distinct `window.*` assignments in total
    (`flPages`, `flAccess`, `flMeter`, `flMarket`, `flHome`, `flShell`, …). `status.js:19` wraps `window.fetch`.
11. Routing: two systems side by side. Full pages use `#/name/arg` hashes through `window.flPages` (`pages.js`:
    `show()` pushes `#/name`, `fromHash` listens to `popstate` and `hashchange`, `pages.js:61`).
12. The sport views (soccer, football, basketball, …) aren't hash routes: they're switched by `setSport` and the
    `S` state, with match sheets on an internal stack (`S.stack`). Legacy hashes like `/#record` also exist.
13. `/pricing`, `/terms` and similar server paths redirect to `/#/<page>` (`PRETTY`, `server.py:2690`).
14. Persistence: browser `localStorage` (+ IndexedDB in the inline script) for prefs, boards and follows; server JSON files mirrored to Postgres.
15. The Discord bot and graders reuse the same Python modules (`discord_bot.py`, `pick_*`, `record.py`, `propbook.py`).

## 4. Known smells, checked

### a. Soccer app logic inline in `index.html`: **confirmed**

The third inline `<script>` runs from `index.html:1194` to `index.html:5003`, about 3,800 lines, with no file of its own.

- `loadDay`: `index.html:1286`
- `cj` (memoised JSON fetch): `index.html:2349`
- `standingsFor`: `index.html:4521`
- `predict`: `index.html:4547`
- Also in there: league list `LEAGUES` (1197), global state `S` (1222) and `window.S` (1226), `esc` (1229), `getJSON` (1254), `pct` (2201), `api` (3919), the prediction constants `SHRINK` and `HOME_EDGE`/`AWAY_EDGE` (4517-4518), `pois` (4546).

### b. Duplicated helpers: **confirmed**

- **`esc()`**: 51 copies with the same body. `index.html:1229`, `lab.html:465`, and one in each of 49 JS files, for
  example `admin.js:9`, `access.js:31`, `home.js:8`, `predictions.js:14`, `shell.js:6`, `pages.js:110`,
  `schedule.js:102` (named `escH`). `fmt.js` exists as a shared formatter but most files don't use it.
- **`pct()`**: `Math.round(x * 100)` at `index.html:2201`, `history.js:13`, `labtools.js:19`, `me.js:10`,
  `parlays.js:15`, `predictions.js:17`, `evidence.js:19`; as `pc` at `predict.js:8` and `whatif.js:20`. Different
  behaviour under the same name: `propx.js:20` and `lab.html:469` (adds `%`, handles null), `ufc.js:286` and `417`
  (a ratio), `research.js:1078` (a bar width), and `fmt.js:15` (a third signature).
- **JSON fetch wrappers**: about 20, each with its own timeout, credentials and error handling. `getJSON`
  (`index.html:1254`), `cj` (`index.html:2349`), `api` (`index.html:3919`, `lab.html:493`, `parlaycore.js:79`), `getJ`
  (`parlaycore.js:78`, `schedule.js:44`), `fetchJSON` (`labpage.js:148`), `get` (`dates.js:26`, `edge.js:13`,
  `history.js:43`, `datastatus.js:36`, `labtools.js:25`, `predictions.js:41`, `propx.js:252`, `transfers.js:17`,
  `owner.js:16`, `referrals.js:12`, `profile.js:92`), `post` (`owner.js:17`, `transfers.js:18`, `pricing.js:131`, `profile.js:244`).
- **erf / Phi**: two different approximations. Abramowitz-Stegun 7.1.26 `erf` + `Phi` in `meter.js:7-8`,
  `lab.html:700-701`, `parlaycore.js:45-46`, `whatif.js:34-35`. A-S 26.2.17 normal CDF in `football.js:239` (`phi`) and
  `basketball.js:263` (`bbPhi`). Python: `forecaster.py:373` (`math.erf`) and inline in `discord_bot.py:589`.
- **Poisson**: identical `pois(k, l)` at `index.html:4546`, `whatif.js:36` and `hockey.js:172` (`hkPois`); `poisCdf`
  at `meter.js:9` and `lab.html:702`; array and tail forms at `parlaycore.js:57` and `59`. Python: `forecaster.py:406`, `discord_bot.py:572`.

### c. About 172 empty catch blocks: **confirmed, and the count is higher: 213**

Counting `catch {}` and `catch (e) {}` with nothing inside: 213 in the front end, 181 in the 80 JS files (ESLint's
`no-empty` agrees: 181), 18 in `index.html` and 13 in `lab.html`. On top of those: 92 promise swallows
`.catch(() => {})` and 47 Python `except …: pass` blocks.

Most per file: `index.html` 18, `lab.html` 13, `onboard.js` 12, `settings.js` 10, `labtools.js` 9, `labpage.js` 9,
`transfers.js` 8, `daily.js` 8, `search.js` 7, `predictions.js` 7, `home.js` 7. Examples: `index.html:18`,
`index.html:1545`, `index.html:2090`, `index.html:2649`, `pages.js:22-23`. Many guard `localStorage` (private mode) and
are harmless; the ones around fetches and rendering hide real failures.

### d. About 79 synchronous scripts, no bundling or minification: **confirmed exactly**

79 external `<script src>` tags plus 4 inline, none with `defer` or `async` (lines listed in section 1). No
`package.json`, bundler or minifier. The server gzips and ETags them (`server.py:3026`), and raised the listen backlog
to 256 because "a script that never arrives leaves half the page undefined" (`server.py:3250-3252`).
`lab.html` adds 5 more classic scripts.

### e. `meter.js` claims to copy `lab.html`, which no longer exists: **not confirmed as stated**

`lab.html` exists (1,176 lines) and is served at `/lab` (`server.py:2386`). `meter.js:2` says its `judge()` is copied
from `judge()` in `lab.html`, and that function is at `lab.html:703`. The real smell is a **drifting copy**:
`meter.js:13` and `lab.html:703` already differ. The Lab applies the home/away adjustment only when its venue filter is
"all", and also returns a fair line and notes; `meter.js` doesn't. `lab.html` loads `meter.js` too (`lab.html:428`),
so both copies run on that page.

### f. Fixed-weight blending of model and market in every sport's predict: **confirmed, with exceptions**

Every sport that has a market blends with hard-coded constants, and the weights differ by sport:

| Sport | Where | Win chance | Other |
|---|---|---|---|
| Soccer | `index.html:4574` | 0.6 Kalshi + 0.4 model | |
| Football | `football.js:263` | 0.55 market/book + 0.25 ESPN FPI + 0.20 model, renormalised | total 0.6 / 0.4 (`football.js:269`) |
| Basketball | `basketball.js:293`, `299` | 0.7 market + 0.3 model, then 0.8 + 0.2 ESPN | spread 0.7 / 0.3 (294), total 0.7 / 0.3 (297); list view 0.7 / 0.3 Kalshi (`basketball.js:276`) |
| Baseball | `baseball.js:303` | 0.6 market + 0.4 model | total 0.6 / 0.4 (306) |
| Hockey | `hockey.js:207` | 0.65 market + 0.35 model | total 0.6 / 0.4 (208); list view 0.6 / 0.4 ESPN (192), 0.7 / 0.3 Kalshi (194) |
| Tennis | `tennis.js:111` | 0.65 market + 0.35 model | |
| Boxing, UFC | `boxing.js:203`, `ufc.js:296` | model only, no market blend | |
| Server forecasts | `forecaster.py:750` (soccer 0.6 / 0.4), `forecaster.py:932-935` (football 0.55 / 0.25 / 0.20), `939` (total 0.6 / 0.4), `1136` (Claude 0.5 / 0.5) | | |

The weights also appear as copy in the UI (`basketball.js:207` "blended 70/30", `tennis.js:416` "(65%)",
`forecast.js:126` "(55%)", `forecast.js:143` "50/50"), so changing a weight means changing text too.

### Also found

- `discord_bot.py:1101`: undefined `sport` (see section 2). `/lineup` for soccer crashes.
- `shell.js:48`: duplicate object key `trophy`. `pick_parse.py:138`: duplicate dict key `"rushyd"`.
- `server.py:409`: non-raw regex string with `\s` (a `SyntaxWarning` today, an error in a future Python).
- Tests write to the real `.floodlight-cache/` instead of a temp folder.
- README says port 8642; `CLAUDE.md` says to preview on 8650. `CLAUDE.md` says to work on `redesign`, but `redesign`
  is 283 commits behind `main` with nothing of its own.
- The Obsidian "Open issues" note still says `render.yaml` has `plan: free`; PR #79 set it to `starter`.

## 5. Plan for the next prompts

Off limits throughout: legal pages (`legal.js`), Stripe and payments (`billing.py`, `/api/billing`), pricing and plans
(`plans.json`, `entitlements.py`, `pricing.js`, `plan.js`, the plan parts of `account.js`). Their duplicated helpers
stay as they are. Data sources and response shapes stay the same.

Tests to add first, before any refactor:

1. **Run what exists on every PR.** Add a CI workflow that runs `pytest tests`, `tests/test_labshare.py` and the six
   Node unit files (under a minute). Browser suites run on demand or nightly (about 8 minutes). Point tests at a temp
   `FLOODLIGHT_DATA_DIR`.
2. **Pin the numbers (characterisation tests).** Fixed inputs → exact outputs for `predict` (soccer), `fbPredict`,
   `bbPredict`, `bsPredict`, `hkPredict`, `tnPredict`, `bxPredict`, `ufcPredict`, `meter.js judge`, and
   `forecaster.model_soccer` / `model_football`. Load the browser files in Node's `vm` the way
   `tests/parlay_relate.test.js` already does; the soccer `predict` loads from the inline script with a small stub.
3. **Prove the copies agree.** One test feeds the same inputs to every `esc`, `pct`, `erf/Phi`, `phi`, `pois` and
   `poisCdf` copy and asserts the outputs match (within 1e-6 between the two normal-CDF formulas). That turns "merge
   the helpers" into a change the tests can check.
4. **Pin response shapes.** Start the server on a spare port (the pattern in `test_accounts_billing.py`) and snapshot the
   keys of `/api/me` (signed in and out, gated and open), `/api/version`, `/api/record`, `/api/grading/status`,
   `/api/forecast`, `/api/markets` with stubbed upstreams.
5. **Page boot smoke test.** Playwright with `ui_stub.js`: load `/`, assert no console errors, every expected
   `window.fl*` object is defined, and the soccer list, a sport page and `#/predictions` render. This guards against
   load-order breakage when scripts move, get `defer` or get bundled.
6. **Lint baseline.** Add ESLint and ruff configs that pass on today's code (existing empty catches as warnings), so
   new ones fail in CI.

Then, one small PR per step, each showing the diff and the test output:

1. Fix the three real bugs (`discord_bot.py:1101`, `shell.js:48`, `server.py:409`).
2. Add one shared helpers file loaded first (`esc`, `pct`, JSON fetch, `erf/Phi`, Poisson) and switch files over in
   small batches, skipping the off-limits files. The tests from step 3 must stay green.
3. Move the inline soccer script into `soccer.js` as a pure move (same order, same globals), then split it.
4. Replace empty catches with a small `flQuiet(err, where)` that logs in dev and counts in analytics, file by file.
5. Put the blend weights in one table per sport with the same values, so outputs don't change. Change a weight only
   after a backtest on the graded record, with the UI text updated in the same commit.
6. Only then: `defer` on scripts, then an optional bundle and minify step.
