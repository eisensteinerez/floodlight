# Floodlight

Live scores, odds and predictions for football, basketball, baseball, hockey and tennis.

## Run on your computer

    python3 server.py        # then open http://localhost:8642

## Hosting (free, on Render)

`render.yaml` sets up one free Render web service that serves both the site and its `/api/` backend.

The hosted site is members only. Every member gets every service (Live scores, The Lab, Predictions, Transfer
window, Profiles and awards, Alerts) unless an owner or admin switches one off for them on the **Members** page.
Only the switched-off services are stored, so a service added to `SERVICES` in `server.py` is on for everyone.
Owners and admins invite people with a link, pause or remove them, and see every change in the activity log.
The account named in `FLOODLIGHT_ADMIN` is always an owner.

Environment variables (set in the Render dashboard):

- `FLOODLIGHT_ADMIN` – the admin's username.
- `FLOODLIGHT_ADMIN_PASSWORD` – the admin's password. The admin account is created from these on start.
- `DATABASE_URL` – a free Neon Postgres connection string (https://neon.tech). Keeps members, sessions and
  forecasts when Render's disk is wiped.
- `FLOODLIGHT_OPEN=1` – optional, turns members-only off.
- `ANTHROPIC_API_KEY` – optional, turns on AI research forecasts (paid by usage on your Anthropic account).

The live site runs on Render's paid Starter plan, which stays awake, so nothing has to ping it. Its disk is still
wiped on every redeploy: without `DATABASE_URL`, members and forecasts reset then. (On Render's free plan the service
sleeps after 15 minutes without visitors and takes about a minute to wake up.)

## Versions and going back

Every merge to `main` becomes a version, `v1.<n>`, by itself (`.github/workflows/release.yml` runs `tools/release.py`):
a git tag, an entry at the top of [CHANGELOG.md](CHANGELOG.md), a [GitHub Release](https://github.com/eisensteinerez/floodlight/releases)
listing the pull requests, and `version.json`, which the site shows in its footer and at `/healthz`
("FloodLight v1.12 · Dec 8"). `v1.0` is the known-good baseline: `main` on 8 December 2026 before versioning.

**Describing a change.** A pull request adds `changes/<short-name>.md`: first line `PR: <number>`, then 2 to 4 lines on
what people will see differently, in plain words. Before and after screenshots go in `docs/releases/next/`, with
`before` or `after` in the file name; the release moves them to `docs/releases/v1.<n>/` and links them in the changelog.
Without a note, the changelog uses the pull request's title. `python3 tools/release.py --dry-run` shows the next entry.

**Going back to a version.**

```
scripts/rollback.sh v1.<n>            # e.g. scripts/rollback.sh v1.0
scripts/rollback.sh v1.<n> --no-merge # open the pull request, merge it yourself
scripts/rollback.sh v1.<n> --dry-run  # make the commit locally and show it, push nothing
```

It makes the branch `rollback/v1.<n>` from the latest `main` with one new commit that puts every file back exactly as it
was at that tag (files added since are removed; `CHANGELOG.md`, `docs/releases/` and `changes/` keep today's history),
opens a pull request, waits for the checks (`.github/workflows/ci.yml`) and merges it. `main`'s history is never
rewritten and nothing is force-pushed. Render then deploys it, and it becomes the next version, whose changelog entry
says what it rolled back to. Needs `git` and the GitHub CLI (`gh auth login`).

**Instant rollback of a bad deploy.** Render dashboard › the floodlight service › Deploys › a recent good deploy ›
**Rollback** › **Rollback to this deploy**. Render redeploys that build as it was, with no new build, but `main` is
unchanged. A dashboard rollback also turns off automatic deploys, so merges stop going live until you turn them back on
under the service's Settings. Follow it with `scripts/rollback.sh` so `main` matches, then turn automatic deploys back
on. Render keeps only a limited number of recent builds (it depends on the plan), so older versions need the script.

**Preview deploys.** Render can give every pull request its own preview address (service › Previews › Pull Request
Previews › Manual, then put `[render preview]` in a PR's title). Each preview is billed at the service's own rate while
it runs, and it would start with the same secrets as the live site (database, Stripe, Discord), so it is left off.

## Accounts, plans and payments

Members sign up with a username, an email address they confirm, and a password (hashed with scrypt; older PBKDF2 hashes
are upgraded at the next sign-in). They can sign in with a username or email, ask for a one-time email sign-in link,
reset a password, get a username reminder, change their email (confirmed at the new address), turn on two-step sign-in
with an authenticator app, see and sign out their devices, download their data and delete their account. Deleting also
cancels billing and takes down shared board links, competition picks, support tickets, the invite code and usage history.

**Plans** live in `plans.json`: prices (in cents), trial, grace and refund days, Group seats, gift codes, the Free
limits, the feature names, which features each plan includes and the Free-vs-Plus rows on the pricing page. Change a
number there and restart; the pricing, account and policy pages all read it through `/api/plans`. `entitlements.py`
is the one place that decides what a plan allows (`can_use_unlimited_lab`, `can_create_group` and so on; the browser
gets the same names as `window.flEntitlements`). `billing.py` handles Stripe and works out which plan a member is on.

**Limits** (Free's daily Lab searches, boards, follows) stay off until the owner turns on Account › Business › Apply
Free plan limits, or sets `FLOODLIGHT_PAYWALL=1`. Every limit on requests (login, sign-up, emails, invites, sharing,
data reports, checkout) is a named rule in `ratelimit.py`.

Environment variables (Render › Environment):

| Variable | Needed for | Notes |
|---|---|---|
| `STRIPE_SECRET_KEY` | Checkout | A test key (`sk_test_…`) takes test payments. Without a key there is a built-in test checkout only owners can use on the hosted site. |
| `STRIPE_WEBHOOK_SECRET` | Keeping plans in step | The signing secret (`whsec_…`) of the webhook endpoint below. |
| `FLOODLIGHT_BILLING_LIVE` | Real charges | A live key (`sk_live_…`) is refused unless this is `1` and storage is durable. Only set it once Erez says go. |
| `STRIPE_PRICE_PLUS`, `STRIPE_PRICE_PLUS_ANNUAL`, `STRIPE_PRICE_GROUP` | Optional | Use existing Stripe prices. Otherwise prices are found by lookup key (`floodlight_plus_month_499usd` and so on), and created in test mode. A new price in `plans.json` gets a new lookup key, so the old Stripe price is never reused for it. |
| `FLOODLIGHT_PLANS_FILE` | Optional | Another copy of `plans.json`. A broken file falls back to the repository's, with a warning in the log. |
| `FLOODLIGHT_PAYWALL` | Optional | `1` turns the Free limits on regardless of the owner switch. |
| `RESEND_API_KEY`, `MAIL_FROM` | Emails | Confirmation links, sign-in links, receipts notices, trial reminders. `MAIL_FROM` must be on a domain verified in Resend. Without a key, emails wait in Account › Business › Outbox. |
| `FLOODLIGHT_URL` | Links in emails and Stripe | The public address, for example `https://floodlight-x9sl.onrender.com`. |
| `DATABASE_URL` | Durable accounts | Required before taking real money. |

Stripe webhook: in the Stripe dashboard (test mode), Developers › Webhooks › Add endpoint, URL
`https://<your-site>/api/billing/webhook`, with these events: `checkout.session.completed`,
`customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`,
`customer.subscription.trial_will_end`, `invoice.paid`, `invoice.payment_failed`, `charge.refunded`,
`refund.created`, `charge.dispute.created`, `charge.dispute.updated`, `charge.dispute.closed`. Copy its signing secret
into `STRIPE_WEBHOOK_SECRET`. Each event is processed once; one that fails is left for Stripe's retry. In Stripe's
Settings › Payment methods, turn on Cards, Apple Pay and Google Pay; Checkout shows the wallets where the device
supports them. Promotion codes made in Stripe (Products › Coupons) can be typed in at checkout.

## Discord bot

`discord_bot.py` puts Floodlight's research, scores, predictions and lineups in Discord as slash commands:

- `/research player stat [line] [sport] [side] [opponent]` – hit rate over the last 5 / 10 / 20 games, this season and
  against one team. Without a line it uses today's PrizePicks line (or one near the player's average).
- `/props sport [stat] [count]` – today's PrizePicks and Sleeper lines ranked by recent hit rate.
- `/scores sport [league]` – live scores, finals and today's schedule.
- `/predict sport [team]` – win chances from the betting market; with a team, every book's price and the value bets.
- `/lineup team [sport]` – FotMob predicted or confirmed soccer lineups, MLB batting orders and probable pitchers,
  and injury reports for the NBA, WNBA, NFL and NHL.
- `/record [sport] [days]` – Floodlight's own prediction record (see below).
- `/leaderboard [days]` – each pick channel's graded record (see "Pick channel grading").
- `/checkpicks` – admins only: run the pick grading now.
- `/help`

It runs inside `server.py` on the same free Render service, so there's nothing extra to host. Discord sends each
command to `https://<your-site>/api/discord/interactions`; the server answers "thinking..." right away and edits in
the result. It never calls Claude or any paid API, and it caches what it fetches (game logs for an hour, the props
ranking for 15 minutes, game prices for 10 minutes) so a busy channel doesn't multiply requests.

### Setting it up

1. Go to https://discord.com/developers/applications, click **New Application** and name it Floodlight.
2. On **General Information**, copy the **Application ID** and the **Public Key**.
3. On **Bot**, click **Reset Token** and copy the token. Turn **Public Bot** off so only you can add it to servers.
4. In the Render dashboard, open the floodlight service, then **Environment**, and add
   `DISCORD_PUBLIC_KEY`, `DISCORD_APP_ID` and `DISCORD_BOT_TOKEN`. Save, and let it redeploy.
5. Back in the Developer Portal, on **General Information**, set **Interactions Endpoint URL** to
   `https://<your-site>.onrender.com/api/discord/interactions` and save. Discord checks the address right then, so
   the site has to be awake (open it in a browser first).
6. The server registers the slash commands by itself when it starts (only when they changed). Global commands can
   take up to an hour to show up; add `DISCORD_GUILD_ID` with your server's id to have them appear there at once
   (Discord settings > Advanced > Developer Mode, then right-click the server > Copy Server ID).
7. Add the bot to your server: **OAuth2 > URL Generator**, tick `applications.commands` and `bot`, open the link it
   makes and pick your server.

Members only (optional): set `DISCORD_MEMBER_ROLES` to one or more role ids (comma separated) and only people with
one of those roles can use the commands. Server admins always can, and `/help` stays open to everyone. To copy a role
id, turn on Developer Mode (Discord settings > Advanced), then Server Settings > Roles > right-click the role > Copy Role ID.

Scheduled posts (optional): in your Discord channel, **Edit Channel > Integrations > Webhooks > New Webhook**, copy its
URL into `DISCORD_WEBHOOK_URL`. Every day at the hours in `DISCORD_DIGEST_HOURS` (UTC, comma separated, default 14)
the bot posts the top props and predictions for the sports in `DISCORD_DIGEST_SPORTS` (default `nba,nfl,nhl,mlb,soccer`;
sports out of season post nothing).

Staying awake: Discord gives up on a command after 3 seconds, so the server must not be asleep. The paid Render plan
never sleeps, so the old keep-awake jobs (the GitHub ping and the server pinging itself) are gone. On the free plan you
would need an outside monitor that opens `https://<your-site>.onrender.com/api/version` every 10 minutes.

Try a command without Discord: `python3 discord_bot.py try research player="Jayson Tatum" stat=pts`.

## Track record

`record.py` locks in each tracked match's last forecast at kick-off and grades it at full time (ESPN results, or
FotMob for FotMob-only leagues). Predictions › Track record shows the W-L, hit rate, streaks, a 30-day chart,
results by confidence, sport and league, the full history with filters, your own picks next to Floodlight's, and a
shareable record card image. It's saved in `record.json` (and in the database when `DATABASE_URL` is set). Link
straight to it with `/#record`.

## Pick channel grading

`pick_tracker.py` grades the cards posted in the server's pick channels (codex-props, claude-props, instinct-props,
codex-soccer, claude-soccer, instinct-soccer, cafe-picks, parlay-predictor; ez-picks is left out because its picks are
screenshots). It's built to run with nobody checking it:

- **Counting.** In the props channels (codex, claude, instinct) a post is one card, played like a parlay, even when its
  picks are listed as singles: every pick hits = a win, one miss = a loss (10 picks with one miss is 0-1, not 9-1),
  and a push or a player who didn't play doesn't break it (4-0-1 is a win). In cafe-picks and parlay-predictor each
  parlay or ladder is one play and a single with its own stake is its own play. In the soccer channels every pick is its
  own play (four picks that all hit = 4-0).
- **Reading cards** (`pick_parse.py`). Posts split over several messages are joined and the whole post is read.
  TRACK lines win; otherwise the FINAL CARD; otherwise every play under a card heading (NBA PARLAY, PLAY #2, LADDER
  BET, TODAY'S PICK, QUICK CARD, "3-Leg TD Parlay", a staked single like "Bears 1Q -2.5 • 0.5u"). A heading that
  says how many legs ("4-leg parlay") ends the card at that many; picks listed after it, and under EXTRA LEGS, ADD-ONS,
  BACKUPS or "legs considered", are graded and shown as extras but never counted. Each leg keeps its own day
  ("(BAL @ CAR, Sun)"), a Sunday menu posted Saturday is Sunday's, and a surname-only leg ("Warren 60+ rush yds") is
  matched with the teams the card names. Breakdowns, tout notes and change logs are skipped, the parlay math line
  trims "insurance" legs, and practice posts are ignored. A later card for the same day and play replaces the
  earlier one; separate plays (Play #1 and Play #2, a best bet and a ladder) all count.
- **Grading** (`pick_grade.py`). NBA/NFL props from the player's ESPN game log for that leg's game (an NFL card
  posted Saturday grades Sunday's or Monday's game); team bets, including quarter and half bets ("1Q -2.5", "1H ML"),
  from ESPN's scoreboard; soccer from FotMob's results (ESPN as backup) on the 90-minute score. Team names match
  strictly: "Ireland" is never "Northern Ireland" or "Ireland U21", and a pick two games could fit isn't graded.
- **Why it hit or missed** (`pick_story.py`). For every miss, push and DNP it reads ESPN's box score, play-by-play,
  injury report and recap: how far off it was ("1 short"), minutes against his last ten games, whether he was seen
  after halftime, the 1st-half/2nd-half split, and whether he got hurt (and came back). A player who left hurt gets 🚑
  and a card's "Lost on:" line names the leg that sank it.
- **Never guessing.** A pick that can't be verified for certain is shown as "couldn't verify" and its card stays out
  of the record. A player is called a DNP only when his team's game is final and he isn't in the box score, and the
  reason is given ("didn't play: left hamstring"). No game for his team isn't a DNP. "Rec" that could be catches or
  yards, or a surname two players fit, is "couldn't verify".

At 12:30 AM Eastern it reads the last two days of posts, grades them and posts in #verified-records: one post per
channel (every card with each pick's result and the reason for each miss, the extras, today's record, all-time record,
win rate, streak and picks hit; a long night is split over several posts so nothing is cut) and a leaderboard. A card
that finishes a day or two late (an NFL card posted Saturday, a Monday night leg) is posted the night it finishes. At 8:00 AM it grades everything again from fresh numbers: it posts what finished since, and if a result
changed it posts the correction. When the reader or grader changes, the first run reads every post since each channel began, grades it all again
and posts a "re-checked" list of the results that changed, then the all-time records. To do that on demand:
**Actions > Grade pick channels > Run workflow** with "history" ticked. No AI, no paid APIs. Tests on real posts: `python3 tests/test_picks.py`.

Discord often blocks requests from Render's shared address (Cloudflare "error 1015"), so the grading runs first on
GitHub Actions (`.github/workflows/grade-picks.yml`, free), with one repository secret under **Settings > Secrets and
variables > Actions**: `DISCORD_BOT_TOKEN`, the same value as on Render. GitHub's timer is best-effort (it can run late
or not at all), so if a set time isn't posted within 35 minutes, the server posts it from minute 40. They share one
record, encrypted with a key made from the bot token (the `pick-data` branch and the server's `/api/picks/state`; the
newest wins), so nothing posts twice. To grade and post right away: **Actions > Grade pick channels > Run workflow**
with "now" ticked.
`/checkpicks` shows every card the bot read and how each pick graded, without posting (`post:True` posts).

It needs **Message Content Intent** turned on (Discord Developer Portal › your app › Bot › Privileged Gateway Intents)
so the bot can read the posts. Optional settings: `DISCORD_TRACK_CHANNELS`, `DISCORD_RECORDS_CHANNEL`,
`DISCORD_TRACK_TIMES` (default `00:30,08:00`). Try it locally with the bot token set: `python3 pick_tracker.py try`.
