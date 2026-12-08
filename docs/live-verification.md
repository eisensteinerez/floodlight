# Live-site verification

The vault's Open issues lists about 15 features that were only checked on stand-in data, because the build machine
can't reach ESPN, the books or Render. `tests/live/live.test.js` checks them on the real site with Playwright.

## Running it

It needs a member account made for testing (not the owner's), with two-step sign-in off. Don't use a real member.

    FLOODLIGHT_TEST_USER=… FLOODLIGHT_TEST_PASS=… node tests/live/live.test.js
    FLOODLIGHT_URL=https://… node tests/live/live.test.js      # another address
    node tests/live/live.test.js --only=PR73,PR76               # some checks only
    node tests/live/live.test.js --stub                         # the harness itself, on a local server with stand-in feeds

Needs Node 18+ and Playwright with Chromium (`npm i -g playwright && npx playwright install chromium`). Run it from a
machine that can reach the site and ESPN (a Mac or a GitHub runner); the cloud build machine can't.

It writes `docs/live-verification-<date>.md` and screenshots at 1440 and 390 px in `docs/live-verification/<date>/`.
The report has a pass / fail / not testable today / manual table, console errors, every same-origin request that failed
or took over 2 s, the 10 slowest endpoints, and one signed-in load of Home: every request with timings, the third-party
hosts the browser calls, CORS failures and the slow requests. That load is the baseline for the performance and
data-layer work (Prompts 4 and 5).

## Safety

Read-only. It signs in, opens pages and reads `/api/*` answers. It doesn't post to Discord, start grading, change a
grade, open Stripe, send a support ticket, or follow, save or share anything. A check that would need one of those is
marked **manual** with the steps. It's safe to run every day.

## The checklist

"Not testable today" means the slate had nothing to look at (no live game, no open lines) and says why.

| PR | Check | What it looks at |
|---|---|---|
| PR62 | pr62-grading-status | /api/grading/status answers and grading ran in the last day |
| PR62 | pr62-handoff-log | Render log shows "grading: took the previous server's record" after a deploy |
| PR62 | pr62-predictions | Predictions: vs/at matchup and warning tags on real props |
| PR63 | pr63-mc-refresh | Match centre: buttons keep their names through live refreshes |
| PR63 | pr63-national-tv | Live: the National TV group holds only national networks |
| PR63 | pr63-watch-filter | Live: the Watch menu filters the list |
| PR64 | pr64-profile | Player profile: overview tiles, What changed, Career controls (real NBA player) |
| PR65 | pr65-home-briefing | Home: briefing and the Tonight row on a real night |
| PR65 | pr65-members | Members page with more than one real member |
| PR65 | pr65-parlays | Parlays: the example uses a real board |
| PR66 | pr66-record-widget | "How we have done" never says "did not load" |
| PR67 | pr67-no-expired | No finished or started game's props in the feed |
| PR67 | pr67-one-card | One card per player on Predictions |
| PR68 | pr68-keyboard-mc | Keyboard only: a real match centre keeps focus inside and Escape returns |
| PR68 | pr68-live-filters | Every Live filter has a name and keeps the page on screen |
| PR68 | pr68-phone | Phone: Home and Settings at 390 px, no sideways scroll |
| PR76 | pr76-nfl-upcoming | The Lab's NFL lines are only players with an upcoming game |
| PR76 | pr76-hot-match | Lab Hot list = Prop Explorer's Running hot filter |
| PR69 | pr69-trust-table | Trust and data: source table |
| PR70 | pr70-greeting-counts | Home greeting counts match Your day |
| PR70 | pr70-line-alert | A followed player's line move rings and lands in the inbox |
| PR70 | pr70-test-notification | Settings > Alerts > Send a test notification arrives |
| PR70 | pr70-offline | Installed app opens offline with saved boards |
| PR70 | pr70-competition | Private competition: invite on a second account, pick, leaderboard after the game |
| PR71 | pr71-landing-phone | Landing page on a phone (signed out) |
| PR71 | pr71-help-ticket | Help center ticket answered from the owner dashboard |
| PR71 | pr71-invite | An invite link opens in a private window |
| PR73 | pr73-lab-opens-explorer | The Lab opens on Prop Explorer and its count matches Predictions |
| PR73 | pr73-breakdown | Research panel: breakdown rows add up to the supported edge |
| PR73 | pr73-board-moved | A saved board shows "Line moved to …" |
| PR73 | pr73-share | A shared board link opens read-only in a private window |
| PR73 | pr73-card | Prediction Card shows "Closes in" and the weakest pick |
| PR49 | theme-stadium-gold | Stadium Gold on real Home and Live, no console errors |
| redesign | tiles-basketball-tennis | Basketball and tennis tiles on real data |
