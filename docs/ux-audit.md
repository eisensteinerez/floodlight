# Floodlight UX and accessibility audit (Prompt 12)

Date: 8 December 2026. Branch: `design/ux-audit`, from `main` after PR 119.

This file was written and committed **before any fix**. Each finding names the screen, the file responsible, a
screenshot and what this PR does about it. The results after the fixes are added at the end, in the last commit.

## How it was checked

- **Where.** The local server (`python3 server.py`) with the stand-in feeds in `tests/ui_stub.js` and stand-in player
  lines (two NBA lines). The live site (floodlight-x9sl.onrender.com) can't be reached from this session (the proxy
  answers 403), so nothing here was measured on live data. Counts of games and lines are the stand-ins', not real ones.
- **What.** 25 screens: Home as a person lands on it (no address) and `#/`, the eight sport pages, the match centre,
  the four Lab tools, the research panel, Predictions, Pick history, Parlays, Transfer window, Settings, Account,
  Alerts, Help, Trust and data and Plans. Each in all six themes (Night Match, Stadium Gold, Team Colors, Members Club,
  Aurora Glass, Chrono) at 1440, 820 and 390 px: **450 screens**. Signed out: the landing page, log in, sign up and
  forgot password at 1280 and 390. Signed in for the first time: onboarding at 1280 and 390.
- **Tools.** `tests/audit/crawl.js` (new): axe-core 4.14 with the WCAG 2.0 and 2.1 A and AA rules; every visible
  control under 44 × 44 px; anything past the right edge of the screen (including overflow a parent clips); long
  tasks over 100 ms while the screen loads; a screenshot. Once per screen (Night Match, 1440): 40 presses of Tab
  (focus visible, on screen, with a ring); a route change from Home (where focus lands, what a screen reader is told);
  every outside feed and API call left unanswered for 12.5 s (U2: nothing may still be loading without a message and
  Try again). Aurora Glass also with `backdrop-filter` switched off, for browsers and settings without blur.
  `tests/audit/lh.mjs` (new): Lighthouse 13 performance and accessibility, mobile preset, for Home, Basketball, Prop
  Explorer and Predictions in each theme (24 runs), outside hosts blocked.
- **Severity.** Blocker: stops a task for a group of people. Major: fails WCAG 2.1 AA, or breaks a standing rule
  (U2 loading states, 44 px targets on touch). Minor: below best practice, or a measurement worth a follow-up.
- **Not covered.** A real screen reader (VoiceOver, NVDA) was not run; the announcements were checked through the live
  regions in the page. Zoom to 200 % was not run. Admin-only screens were not audited.

## Summary

| | Count |
|---|---|
| Blockers | 0 |
| Major | 12 |
| Minor | 9 |
| Passes worth noting | 6 |

axe found four rules failing, on 258 of the 450 screens; 192 screens had none. No colour-contrast failure in any
theme, at any width, with or without the Aurora blur. Nothing ran past the edge of the screen. Lighthouse
accessibility was 100 on all 24 runs; its only listed failure was the label-in-name rule below (A2).

## Findings

### Names and structure (axe)

| # | Sev | What | Where | File | Screenshot | Plan |
|---|---|---|---|---|---|---|
| A1 | Major | The header search box sets `aria-expanded` on a plain search field (axe: critical, `aria-allowed-attr`). A screen reader is not told it opens a list of results. | Every screen at 1440 (the box is folded away at 820 and 390): 138 screens | `index.html:71` | [today-1440](ux-audit/today-1440.png) | Give it `role="combobox"` and `aria-autocomplete="list"` |
| A2 | Major | Day pills are named "Tuesday, December 8" while they show "Tue 8"; Home's day pills and its "3 live / 2 still to start" buttons read as "3live". Voice control users can't say what they see (WCAG 2.5.3, `label-content-name-mismatch`). | Every sport page, Home, onboarding: 150 screens | `dates.js:45`, `home.js:719`, `home.js:735` | [basketball-1440](ux-audit/basketball-1440.png) | Names start with the words on screen ("Tue 8: Tuesday 8 December"); a space between number and word |
| A3 | Major | Football game cards are named by a sentence that leaves out the visible "Upcoming"/"LIVE" badge and the records (same rule). | Football, all themes and widths | `cards.js:62` (`flCard`) | [football-390](ux-audit/football-390.png) | The sentence becomes the card's first, screen-reader-only text; the drawn parts it summarises are hidden from readers; anything extra under the card is still read |
| A4 | Major | Match centre timeline rows ("Q1 11:00 … Lead change 2–3") are named without the "Lead change" tag (same rule). | Match centre | `matchcentre.js:283` | [match-centre-1440](ux-audit/match-centre-1440.png) | The name repeats the row in its order: time, play, tag, score, then the team |
| A5 | Major | The research panel's number lists (`<dl>`) hold a `<small>` directly in each item, which is not allowed (`definition-list`), so the note is not tied to its number. | Research panel: 18 screens | `propx.js:427`, `rpdeep.js:134`, `rpdeep.js:141` | [research-panel-390](ux-audit/research-panel-390.png) | Each note goes in its own `<dd>` |
| A6 | Major | At 390 px two research-panel tables scroll sideways but can't be reached by keyboard (`scrollable-region-focusable`). The same holds for every `.tbx-wrap` table that overflows. | Research panel at 390: 6 screens | `themes.css:284` (`.tbx-wrap`); markup in several files | [research-panel-390](ux-audit/research-panel-390.png) | One rule in `shell.js`: a table box that overflows gets `tabindex="0"`, `role="region"` and a name ending "scrolls sideways"; removed again when it fits |

### Keyboard and focus

| # | Sev | What | Where | File | Plan |
|---|---|---|---|---|---|
| K1 | Major | After a route change (a link, Back, a typed address) focus stays on `<body>` and nothing is announced: on 17 of the 19 screens tested, Tab restarts from the top of the page and a screen reader hears nothing. Only the Lab's Compare, Matchup and Trends move focus (each on its own). | Sports, Predictions, Pick history, Parlays, Transfers, Settings, Account, Alerts, Help, Trust and data, Plans | `pages.js`, `routes.js` (no shared handling) | One place, `shell.js`: once the new screen has drawn, focus goes to its heading and a polite live region says "<screen> page". Left alone when the screen already put focus inside itself or a dialog is open |
| K2 | Minor | The sports row is marked `role="toolbar"` but the arrow keys do nothing; the day strip is 15 Tab stops with no arrow keys. | Every sport page, Home | `shell.js:82`, `dates.js` | Arrow keys, Home and End move along any `role="toolbar"` row and the day strip; Tab still stops on each button |
| K3 | Minor (no change) | The crawl flagged Predictions' filter selects and the Lab's "Ask" box as having no focus ring. Checked by eye: the ring is drawn on their wrapper (`.pd-fs:has(select:focus-visible)`, `.lab-ask:focus-within`). The "iframe" stop in Matchup is the Lab workspace frame, whose controls have their own ring. | Predictions, Lab | `pages.css:2454`, `pages.css:203` | None |
| K4 | Pass | Every Tab stop on all 25 screens was on screen and visible; nothing lost focus to an element that was removed. The research panel and match centre keep Tab inside and return focus on Escape (`overlay.js`). | | | New test locks it in |

### Touch targets (44 × 44 px)

| # | Sev | What | Where | File | Plan |
|---|---|---|---|---|---|
| T1 | Major | On a phone: filter chips 36 px tall, Prop Explorer's sort headers 32 px, the Predictions card's Follow / Share / Report links 36 px, the football week button 40 px. | Prop Explorer, Predictions, Football at 390 | `themes.css:1074` (`.kit-chip`), `pages.css:3744`, `pages.css:1993`, `base.css:398` | One touch block in `themes.css`: on a touch screen, or any screen 820 px or narrower, chips, small buttons, sort headers, the sport and hub chips and the week button are at least 44 px (sort headers also 44 px wide). The look above 820 px with a mouse is unchanged |
| T2 | Minor (no change) | At 1440 with a mouse, the sport tabs (40 px), side-rail leagues (40–42 px) and hub chips (38 px) are under 44 px. They pass WCAG 2.5.8 (24 px), and the sport tabs already grow to 44 px on a touch screen. | Desktop | `themes.css:81` | None |
| T3 | Minor (false positive) | The spoiler-free switch (52 × 30) is flagged, but it sits inside its `<label>`, which is the full-width row. The crawl now measures the label for a field inside one. | Match centre, Help | `matchcentre.js:434` | None |

### Loading, late and failed data (U2)

With every outside feed and API call left unanswered for 12.5 s:

| # | Sev | What | Where | File | Screenshot | Plan |
|---|---|---|---|---|---|---|
| L1 | Major | Trust and data still says "Checking…" and "loading" everywhere, with no Try again. | `#/status` | `datastatus.js` | [hung-status](ux-audit/hung-status-1440.png) | After 12 s with no answer: "The status check is taking longer than expected" with Try again (one request, on press) |
| L2 | Major | Lab Trends still says "Reading today's lines…" in all three cards, with no Try again. | `#/lab/trends` | `labtools.js:622`, `labtools.js:627` | [hung-lab-trends](ux-audit/hung-lab-trends-1440.png) | After 12 s: a slow state with Try again in the first card, "Waiting for today's lines" in the others |
| L3 | Major | Lab Compare (and the Lab start list) says "No hot reads yet today" when the lines never answered, which reads as an empty day that isn't one. | `#/lab/compare`, `#/lab` | `labpage.js:142` | [hung-lab-compare](ux-audit/hung-lab-compare-1440.png) | Says the lines are taking longer than expected, with Try again and the Prop Explorer link |
| L4 | Minor | Predictions' "Cooling off" list says "Loading…" in a plain paragraph (only allowed in a `role="status"` line). | `#/predictions` | `predictions.js:800` | [hung-predictions](ux-audit/hung-predictions-1440.png) | `role="status"` on that line |
| L5 | Minor (no change) | Sport pages, Predictions and Home keep their (still) skeleton tiles under the slow-state banner with Try again. The banner meets U2; the grey tiles are only clutter. | Sports, Predictions | `states.js` | [hung-predictions](ux-audit/hung-predictions-1440.png) | Left for a follow-up: removing them changes every sport's loader |
| L6 | Pass | Plans: "The plans didn't load. Check your connection and try again" (U2 re-check). Home, the eight sport pages, the match centre, Prop Explorer, the research panel, Parlays, Transfers and Pick history all show Try again by 12 s. No "Loading…" text in a heading anywhere. | | | [hung-plans](ux-audit/hung-plans-1440.png) | None |

### Phones, motion and wording

| # | Sev | What | Where | File | Plan |
|---|---|---|---|---|---|
| D1 | Major | Full-screen panels on a phone (research panel, match centre, a game's side panel) can only be closed with the small close button or Back; pulling them down does nothing. | 390 px | `overlay.js` | Pull down from the panel's header (top 88 px) past 96 px, or flick, and it closes the way its Close button does; a short or sideways pull springs back; never from lower down, where the panel scrolls and charts take the finger. The More sheet is not an overlay-managed panel and is left for a follow-up |
| C1 | Minor | Our number is called "Floodlight chance" (research panel, onboarding, and the legal page), "Floodlight's chance" (Predictions card and glossary, evidence tiles, line card) and "Our chance" (Home's plays, line card bar). The grade is "Evidence quality" everywhere except onboarding ("Evidence grade"). | Predictions, Home, Lab | `predictions.js`, `evidence.js`, `linecard.js`, `home.js`, `onboard.js` | One label: "Floodlight chance" and "Market chance" (the legal page's term; legal text not touched); "Evidence quality" |
| M1 | Pass | Reduced motion: every animation and transition is switched off by the system setting or Settings' "Reduce motion" (`base.css:817`, `themes.css:301`), and every smooth scroll in the scripts checks it. | | | None |
| O1 | Pass | Sign up, log in and forgot password: no axe failure; every field has a visible label and the right `autocomplete` (username, email, new-password, current-password); the age and terms boxes are labelled and required. | | [signup-390](ux-audit/signup-390.png) | None |
| O2 | Pass | Onboarding: "Skip setup" ends it in one tap from any step; Escape does the same; focus starts on the step's heading. Its only axe failures are A1 and A2 behind it. | | [onboarding-390](ux-audit/onboarding-390.png) | None |
| O3 | Pass | Aurora Glass with blur switched off: no contrast failure on Home, Basketball, the match centre, Prop Explorer, the research panel or Predictions, at 1440 or 390. | | [aurora-noblur-390](ux-audit/aurora-noblur-390.png) | None |

### Performance (Lighthouse, mobile preset)

| Theme | Home | Basketball | Prop Explorer | Predictions |
|---|---|---|---|---|
| Night Match | 85 | 64 | 75 | 95 |
| Stadium Gold | 81 | 79 | 90 | 63 |
| Team Colors | 96 | 97 | 87 | 76 |
| Members Club | 99 | 95 | 91 | 91 |
| Aurora Glass | 96 | 98 | 95 | 56 |
| Chrono | 55 | 91 | 98 | 86 |

Accessibility was 100 in all 24. One run each, on a machine that was also running the crawl, so the performance
scores are noisy: the same route moves 30 points between themes that share all of its code.

| # | Sev | What | File | Plan |
|---|---|---|---|---|
| P1 | Minor | Layout shift: Lighthouse measured 0.92 on Stadium Gold Predictions and 0.17 on Chrono Home. Unthrottled, the same screens measure 0.036 and 0, so the big shifts only appear under Lighthouse's slow network and CPU. Unthrottled, every sport page shifts about 0.06 when the sport row (`.tb-row2`) is inserted after the first paint, and Predictions about 0.04 when its help card moves down. | `shell.js` (sport row), `predictions.js` | Follow-up: reserve the sport row's height before it draws, then re-run Lighthouse three times per route |
| P2 | Minor | Three long tasks over 100 ms in 450 loads: Home 103 ms, Baseball 111 ms, Lab Trends 157 ms. | | None now; watch |

## Fix order in this PR

One commit per family, in this order: A1 to A6 (names and structure), K1 (route focus and announcement), K2 (arrow
keys), T1 (touch targets), L1 to L4 (loading states), D1 (pull down to close), C1 (wording). Each with its checks in
`tests/design/d8_a11y.test.js`.

## After the fixes

Run again on the same local server and stand-in data, on all 25 screens in Night Match, Stadium Gold and Aurora Glass
at 1440 and 390 px (150 screens):

- **axe: 0 violations on all 150 screens** (before: 258 of 450 screens had at least one).
- **Touch targets at 390: none under 44 px** except the tennis "All" chip, which measures 43.9 px (rounding).
- Nothing past the screen edge.
- Route changes: focus lands on the new heading and "<screen> page" is announced; Tab then starts in the new content
  (`tests/design/d8_a11y.test.js`).
- With the feeds silent: Trust and data, Lab Trends and the Lab start list show a slow state with Try again at 12 s.

Before and after screenshots: `docs/releases/next/a11y-*-before.png` and `a11y-*-after.png`.

One more, seen while reviewing the screenshots (not in the crawl, which only measures the screen edge):

| # | Sev | What | File | Done |
|---|---|---|---|---|
| V1 | Minor | Prop Explorer at 390: in the hit-rate pills, "12/15" ran past the pill's edge. | `pages.css` (`.px-t .px-hr .kit-hr`) | The count drops under the rate when the cell is too narrow |

Still open (follow-ups): L5 skeleton tiles under the slow banner, P1 layout shift (reserve the sport row's height,
then three Lighthouse runs per route), the More sheet's pull-down, a real VoiceOver/NVDA pass and 200 % zoom.
