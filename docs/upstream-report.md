# Upstream report: ESPN/Sleeper reachability and the Discord /research failure

Prompt 2 of the Dec 8 pack. Written Dec 8, 2026.

## In short

- **Cause found in the code (confirmed).** `/research` turned every ESPN failure into "Couldn't find a NBA player called …".
  `search_player()` and `espn_season()` in `discord_bot.py` caught every exception and returned "nothing found".
  So whenever ESPN failed from a server, every player looked missing. That matches the vault's symptom: it "fails for every player".
- **Why only on Render (not yet proven).** The probe that answers this has to run on the Render instance, and it could not run from here.
  This build container reaches the internet through an agent proxy that refuses ESPN, Sleeper, PrizePicks, FotMob, Flashscore, Kalshi, MLB, NHL and TheSportsDB (the output is below).
  I also have no Render access and no owner sign-in. The probe is built and ships with this PR.
  The section "To finish this report" lists the two clicks that fill in the table.
- **Whatever the network cause, the failure is now honest and survivable.**
  - `/research` names the provider, the failure class and when it last answered.
  - It never sits on "thinking".
  - It serves the last good copy (up to 3 days old) and labels it.
  - Grading keeps the pick pending and retries.

## 1. Reproduction: the exact calls /research makes

Command: `python3 discord_bot.py try research player="Jayson Tatum" stat=pts line=24.5`

| Step | Request | Headers |
|---|---|---|
| 1. Find the player | `GET https://site.web.api.espn.com/apis/common/v3/search?query=Jayson%20Tatum&type=player&sport=basketball&limit=6` | Mac `try` path: `User-Agent: Mozilla/5.0` only. On Render (through `server.fetch`): the full Chrome UA, `Accept: application/json`, `Accept-Language: en-GB,en;q=0.9` |
| 2. This season's games | `GET https://site.web.api.espn.com/apis/common/v3/sports/basketball/nba/athletes/{id}/gamelog?season=2027` | same |
| 3. Last season's games | the same with `season=2026` | same |
| 4. Team and photo | `GET https://site.web.api.espn.com/apis/common/v3/sports/basketball/nba/athletes/{id}` | same |
| 5. Posted lines (optional) | Sleeper and PrizePicks through `dfs.py` (failure ignored) | Chrome UA, Origin/Referer for PrizePicks |

If the roster record (`players.py`) has loaded, step 1 is answered from it, and the first network call is step 2.

The reply from this container, before the fix:

```
{"embeds": [{"description": "Couldn't find a NBA player called Jayson Tatum.", "color": 6583435}]}
```

And after:

```
upstream: provider=ESPN family="common/v3 search" host=site.web.api.espn.com status=- ms=199 bytes=0 result=network try=1
upstream: provider=ESPN family="common/v3 search" host=site.api.espn.com status=- ms=23 bytes=0 result=network try=4
discord: /research ESPN network -> outage reply instead of "Couldn't find a NBA player called Jayson Tatum."
**ESPN is unavailable from our server right now** (couldn't be reached). It hasn't answered since the server last started.
Nothing is wrong with what you typed. Try again in a few minutes; the site's Trust and data page shows when it is back.
```

The same thing happened with a found player and failed game logs. `espn_season()` returned `[]`, and the reply said "{name} has no points numbers in their recent games".

## 2. Probe output

### From this build container (not Render)

Every provider is refused by the container's own proxy. This proves nothing about Render; it shows the probe's format.

```
ESPN site.api scoreboard                                   network   219 ms  Tunnel connection failed: 403 Forbidden (agent proxy)
ESPN site.web.api player search (/research step 1)         network   217 ms  same
ESPN site.web.api game log (/research step 2)              network   303 ms  same
ESPN site.api game log (fallback host)                     network   242 ms  same
ESPN core API                                              network    31 ms  same
ESPN player search, bare "Mozilla/5.0" (the Mac's try path) network   33 ms  same
Sleeper / PrizePicks / FotMob / Flashscore / Kalshi / MLB / NHL / TheSportsDB   network, same
```

### From Render

**Still to run** (see the last section). Paste the probe table here, one row per read: result, HTTP status and time.

| Read | Result on Render | Status | Time |
|---|---|---|---|
| ESPN site.api scoreboard | | | |
| ESPN site.web.api player search (/research step 1) | | | |
| ESPN site.web.api game log (/research step 2) | | | |
| ESPN site.api game log (fallback host) | | | |
| ESPN core API | | | |
| ESPN player search, bare "Mozilla/5.0" | | | |
| Sleeper | | | |
| PrizePicks | | | |
| FotMob | | | |
| Flashscore | | | |
| Kalshi | | | |
| MLB | | | |
| NHL | | | |
| TheSportsDB | | | |

## 3. The checks, in the order the prompt asks

| Check | What the code says | How the probe settles it |
|---|---|---|
| User-Agent and headers differ from the Mac | Yes. The Mac's `try` path sends a bare `Mozilla/5.0`; Render sends a full Chrome UA. upstream.py now sends the same full headers on every provider read. | Compare the two "player search" rows. If only the bare-UA row answers, the UA was the cause. |
| Missing or changed query parameters | No. The same functions build the same URLs on both machines. | Nothing to run. |
| ESPN host (site.api, site.web.api, core) | /research uses site.web.api only. upstream.py now retries a failed site.api read once on site.web.api, and the other way round. | Compare the site.api and site.web.api game-log rows. If one host answers and the other doesn't, the fallback fixes it. |
| Rate limiting from the 6-request queue | The API gate (`FLOODLIGHT_API_THREADS`, 6 on Render) limits page requests, not the bot. The bot answers Discord in under 3 s and works in its own threads, two commands at a time. A queue makes replies slow, not "not found" for every player. | The 24-hour table counts `http_429`. Any 429s from ESPN show there. |
| Memory pressure | `_memory_guard` clears caches above `MEM_LIMIT_MB`. That makes reads slower, not failed. | Render's memory graph. Nothing in the probe. |
| A true IP block | Not ruled out. Akamai (ESPN's CDN) refuses some datacentre ranges with 403 or an HTML "Access Denied" page. | A `refused (403)` or `sent a block page` result on every ESPN row, including the core API, means an IP block. |

## 4. What changed (free fixes only, no proxy, no paid service)

- **upstream.py** wraps `urllib.request.urlopen` once at server start. Calls to Stripe, Discord, email and GitHub pass straight through, untouched and unlogged.
  - Each data-provider read logs one `upstream:` line: provider, endpoint family, status, time, size and result. The query string is never logged.
  - Failure classes: `timeout`, `http_403`, `http_429`, `http_5xx`, `http_4xx`, `html_block`, `empty`, `json_error`, `network`.
  - Retries cover GET only, on 429, 5xx and timeouts: two more tries, with full-jitter exponential backoff from 0.5 s, capped at 6 s. A short `Retry-After` is honoured. Transfermarkt keeps its own cool-down.
  - Calls in flight are capped per provider: ESPN 4, Transfermarkt 2, others 3.
  - ESPN reads fall back between hosts.
  - Memory stays bounded: 24 hourly buckets per provider, the last 60 calls, and the last 400 failure marks.
- **Owner-only `GET /api/admin/probe`** sends one cheap read per provider. It skips retries and fallback, so the answer is the provider's own. It is limited by `ratelimit.py` to 6 an hour.
- **Trust and data, Admin mode**: a new table shows each provider's 24-hour success rate, its reads and its last failure (class, endpoint, host and time). The owner also gets a "Run the provider probe" button there.
- **/research and the other Discord commands**:
  - If a provider failed during the command, the reply names it, says how it failed, and gives its last good time (a Discord timestamp, shown in each reader's own zone). It no longer says the player wasn't found.
  - /research hands back the last good copy (up to 3 days old) when ESPN fails. The reply starts: "ESPN is unavailable from our server right now, showing the last reading from …".
  - After 25 s the "thinking" message is replaced with what the bot is waiting on. The answer goes in its place if it arrives within 12 minutes.
  - Discord's own 429 and Cloudflare back-off are unchanged.
- **The Lab**: when a provider fails while other lines are on the board, a notice says it is unavailable, that its lines are off the board until it answers, and when it last answered. The empty-board card gives the last good reading too.
  The rule that a failed provider's lines come off (`provider_unavailable`) is unchanged.
- **Grading**: a grade that would be "not graded" (`unknown`) or `void` is held when a provider failed while it was worked out.
  The pick stays pending with "ESPN didn't answer (…); pending, will retry", and the next run tries again. The five-day give-up does not apply to a pick held this way.
  Hits, misses and pushes come from real numbers and stand. No grading rule changed. Failed reads for the "story of a miss" never hold a grade.

## 5. Tests

- `tests/test_upstream.py` (16 tests):
  - the classifier, for every failure type
  - retries and backoff on a fake clock (5xx, timeout, 429 with `Retry-After`, the cap)
  - no retry for 403, POST or Transfermarkt
  - consistent headers, and untracked hosts left untouched
  - the ESPN host fallback, including on a block page
  - the concurrency cap, the 24-hour report, and per-thread failure marks
  - grading: a pick stays pending while ESPN refuses, then grades when it answers. This holds both for Discord picks and for the site record past the five-day give-up. Both tests fail on the old code, with `unknown`.
  - /research names the provider and its last good time; a real "not found" still says not found; the stale-copy label; the slow reply
- `tests/ui_dec8/p2_upstream.test.js` (8 browser checks at 1280 and 390):
  - the 24-hour table
  - the owner's probe: keyboard, 44 px, results
  - no probe button for a non-owner admin
  - the Lab notice and the empty-board card
  - no sideways scrolling
- Shots: `docs/ux-dec8/before|after/p2-*.png`.

## To finish this report (Erez, about 2 minutes)

1. After this deploys, sign in as the owner. Open Trust and data, turn on Admin mode, and press **Run the provider probe** under Data monitoring. Paste the rows into the table in section 2, or send a screenshot.
2. A few hours later, read the **Server reads by provider** table on the same page. Its ESPN success rate is the measured server-side ESPN rate that Prompt 5 depends on.
   Render's logs carry the same lines: search for `upstream: provider=ESPN`.

How to read the result:
- Every ESPN row `refused (403)` or `sent a block page`: Render's IP range is blocked. Nothing free fixes that. The honest replies above are the fix, and Prompt 5 should not count on server-side ESPN.
- Only some hosts fail: the fallback covers it.
- Only the bare-UA row answers: the headers were the cause, and they are now the same everywhere.
