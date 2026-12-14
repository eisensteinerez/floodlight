# Mobile pass (390 and 360 px)

Owner: the Mobile thread. Scope: the bottom tab bar, responsive rules and the installed app. Everything here lives in
`mobile.css` (loaded last), a few lines of `shell.js` for the tab bar, and `tests/mobile/`.

## What a phone gets

| Piece | Where | Notes |
|---|---|---|
| Bottom tab bar | `shell.js` (the bar and its More sheet), `rd-shell.css` (phones block), `mobile.css` §1 | **Home, Live, Lab, Saved, More** (premium v3, brief 13.2). Docked to the bottom edge, 56 px plus the home-indicator inset, 44 px targets, 22 px icons from the shell's one stroke family, 12 px labels; the lit tab is gold (`--accent`, 600 weight), the others secondary ink. Live carries the live-game count; More carries the parlay slip's legs (a number) or an unread alert (a dot). Lit tab: More while its sheet is open, Saved on `#/lab/watchlist`, Lab on the rest of the Lab, Live on Live, a sport page or a match, More for every other page. The bar steps out of the way while scrolling down (never with reduced motion, an open sheet or a focused field). |
| More sheet | `shell.js` `MORE` and `drawSheetMe`, `rd-shell.css` | A bottom sheet (`role="dialog"`, focus kept inside, Escape and the scrim close it, the page behind is locked): the member (or Log in / Create account), then Research (Parlays, Members for owners and admins only, Predictions, Track record, Transfers), Yours (profile, alerts, favourites, your day and week, competitions), App (settings, help, Trust and data), then the sports. |
| Search | `shell.js`, `search.js`, `mobile.css` §3 | The top bar's magnifier opens the search full screen with the cursor in it; results fill the screen down to the bar; a second press closes them and returns to Home if that is where you were. Placeholder: "Search players, teams, games" (whole at 360 px). |
| Sports strip | `shell.js`, `rd-shell.css` | A scrolling strip under the bar on Home and sport pages, snap-aligned, the chosen sport brought into view and marked by a 2 px rule. Hidden on Live (Live has its own sport select) and on the Lab and Predictions (their own sport filters). |
| Delayed notice | `states.js` (the button), `shell.js` `placeWarn`, `rd-shell.css` | On phones "Some data delayed" sits in the top bar beside the bell as a compact amber "Delayed" control (only its dot under 360 px); it never covers the sports strip. |
| Installed app | `manifest.webmanifest`, `index.html`, `make_icons.py`, `mobile.css` §4 | Standalone, `#0A0B0D` theme and background colours, icons in the Floodlight palette, an iPhone launch screen per screen size. |
| Audit fixes | `mobile.css` §5 | 16 px text fields on touch phones (no iPhone zoom); a sticky first column on tables that scroll sideways. |

## The audit

`node tests/mobile/audit.js` opens every route at 390 and 360 px with phone emulation, stand-in feeds and a fixed
clock, and fails a screen when:

- the page is wider than the screen;
- a tab, chip or button label is cut off;
- a word is broken across two lines;
- a table wider than the screen does not scroll in its own box with its first column held in place;
- a dialog floats in the middle instead of being a sheet or a full screen;
- the tab bar is missing, a tab is under 44 px, or something pressable at the end of the page sits under the bar;
- a text field is under 16 px;
- any reading text is under 12 px, or anything pressed with a thumb is under 44 px in either direction.

It also compares each screen with its baseline in `tests/mobile/baseline/` and says "look" when more than 3% of the
pixels moved. `--update` writes the baselines again; `--out DIR` saves full-page screenshots.

Run it again after another thread's pages merge, fix what it reports in `mobile.css`, then `--update`.

`node tests/mobile/tabbar.test.js` checks the bar's behaviour and the installed-app files.

## Changes to shared files (smallest possible, all additive)

- `shell.js`: the five tabs, their actions (`data-shell="home|live|lab|saved|sports"`; More opens the sheet), the sheet's first row, and which tab is lit. (The first pass, Dec 8, had Home, Props, Games, Search, Account; premium v3 replaced it with Home, Live, Lab, Saved, More. `data-shell="props"` still opens the Prop Board for older links.)
- `search.js`: one selector (`[data-sport]` to `button[data-sport]`). The page's root element carries `data-sport`, so every press outside the search counted as "a sport was chosen" and reopened it.
- `fx.js`, `tools/build.mjs`, `server.py`, `index.html`: `mobile.css` joins the stylesheets, last.
- `shell.js` (Dec 9): `.hm-uptabs`, `.ufc-years` and `.lt-fc` join the list of rows that get a fade on the side with more to see.

## Stadium Gold pass (Dec 9)

The audit now runs in Stadium Gold, the one theme, at 390, 375 and 360 px. What it found and `mobile.css` section 6 fixes:

- the lit tab was a solid gold pill that covered its icon; it is a faint gold pad with a gold icon and label again;
- game tiles on a phone are one dark card in a single column, with no team-colour stripes;
- 44 selectors set text at 9 to 11 px; on a phone they are 12 px (initials inside crests, count badges and form dots are left alone);
- Lab chips, selects, segment buttons and "More filters" are 44 px tall on touch screens;
- three sideways rows (Home's game filter, UFC years, Trend Finder filters) had no fade edge;
- player names in Running hot and Lab tool descriptions wrap instead of ending in "…".

## Lighthouse on a phone (local server, slow-4G preset, Dec 9)

| Page | Performance | Blocking time | Largest paint |
|---|---|---|---|
| Home | 84 | 561 ms | 2.3 s |
| Predictions | 83 | 605 ms | 2.2 s |
| Lab | 77 | 775 ms | 2.8 s |

Not at 90 yet. The page itself is small (about 1,000 elements); the time goes to shared code that every route runs:

- about 1 MB of stylesheets (12,000 rules, six retired themes still in them), so every redraw during load costs a full style pass;
- two "something changed" sweeps that measure the page on every frame while it loads (`shell.js` rows, `states.js` notice);
- the soccer day loader runs on pages that do not show soccer;
- the route change calls `scrollTo` mid-draw, which forces a layout.

Putting both sweeps on a timer was tried and moved the score by less than run-to-run noise, so it was not kept.
These belong to Main and Design; nothing here was changed in their files.

## Pass on v1.100 (Dec 9, later)

The audit now also opens the NHL player page, Lab Watchlist, Streaks and Glossary, and uses 375 x 667 for the short phone.

- **Lab tab strip**: a later rule always faded the right edge and always drew a "›", so at the end of the strip the chevron sat on the last tab and mid-strip tabs read "Wat…". On a phone the fade and the chevrons ("‹" and "›") now follow the strip's real position; the open tab is already scrolled to the middle by `labpage.js`.
- **Lab titles**: "WATCHLIST" at 64 px was wider than a 375 px screen. Lab titles scale with the screen on phones.
- **Prop Board cards**: the player's name and the game line wrap instead of ending in "…".
- **Glossary**: the jump links are 44 px targets.

The stand-in feeds give no top plays, no graded picks and no forecasts, so Home's Top plays cards, the Predictions bars
and the units chart on #/history were checked in their empty states only. The NHL player page opens with the stand-in
player.
- **Toasts**: the empty toast area above the tab bar swallowed taps on whatever sat under it (a Prop Board row on a 375 x 667 phone could not be pressed). It now lets presses through; a toast itself still takes them.
- **Chips**: a chip in a scrolling row is never squeezed under its own label.

### Lighthouse on a phone, v1.100 (local server, slow-4G preset, feeds blocked)

| Page | Performance | Blocking time | Largest paint |
|---|---|---|---|
| Home | 73 to 74 (three runs) | 180 to 285 ms | 5.3 to 6.5 s |
| Predictions | 99 | 137 ms | 1.5 s |
| Lab | 90 | 218 ms | 3.1 s |

Predictions and the Lab are at 90 or above. Home is held back by one thing: its largest element paints 5 to 6 s in
(render delay, not download). Outside feeds are blocked on the test machine, so this may be the delayed-data state
arriving late; it needs a check against the live site by someone who can reach it.

## Pass on v1.110 (Dec 9, msg-18): checked with data

The audit now runs **with the repo's fixtures by default** (`tests/fixtures/lab_board.js`, `tests/design/pred_fixtures.js`,
`tests/design/_player_stub.js`): 46 player lines, forecasts, graded picks with the units chart, a player game log.
`--empty` keeps the old run (baselines in `tests/mobile/baseline-empty/`). There is no NHL player fixture in the repo, so
`#/player/nhl/…` still opens with the stand-in player.

Found with data in the screens, fixed in `mobile.css`:

- **#/history was 670 px too wide.** Hidden screen-reader labels inside the wide picks table were positioned against the card, not the table's scroll box.
- **Predictions record card** ("Game picks / Player props") was a fixed 162 px box; a long figure was cut. It takes the full row, the two records side by side.
- **Player page line card** ran past its edge at 375 and 390 ("Supported edge", the Season box).
- **Lab tabs**: the strip ends in a **More** button that lists every Lab page (`shell.js`, additive).
- **Home stats row** ("3 live · 4 games today · …") scrolled with no fade; it joins the fade list.
- 44 px: line stepper, "Details", "How to read a chart", Chart / Table switch. 12 px: the research panel's table note.

### Home on Lighthouse: why it is not at 90, and whose fix it is

Home's largest block is not in its first draw. It arrives after the data requests (the Top plays box or the record
card's text). Lighthouse's phone preset simulates the network, and charges that block with every request and script
that ran before it: 0.6 s observed becomes 5 to 12 s simulated. Predictions scores 99 because its largest block (the
subtitle) is in the first draw.

Tried from the phone side: skipping the rendering of everything below the fold (`content-visibility`) moved the score
by 0 to 2 points, inside the noise, so it was not kept.

What would fix it (Home's own code, Landing+Home / Main): put Home's largest block in the first draw, for example the
Top plays box's final frame from the last good lines kept on the device, or a fixed-size header block, and fill the
figures in place. Then nothing later is larger and the largest paint is the first one.

## Pass on v1.117 (Dec 9, msg-19): bottom sheet, 360 px

- **Prop Board detail is a bottom sheet with the chart first.** A tap on a card opens the sheet from the bottom edge
  (up to 94% of the screen). The header (player, game, Close) stays at the top and carries a grab handle; under it come
  the prop, then the chart, then the hit rates, summary and rank line. A swipe down closes it: from the header at any
  time, from the body when the sheet is scrolled to its top. A drag under 96 px springs back; a sideways drag is left
  to the chip rows and tables. The swipe presses the sheet's own Close button, so the board closes it its own way.
  Shared file touched, additively: `shell.js` (`sheetSwipe`). Test: `node tests/mobile/sheet.test.js`.
- **Research panel** no longer scrolls sideways as a whole: its column kept the width of its widest table (625 px).
  Wide tables scroll in their own box; the edge table wraps its labels.
- **360 px** (smallest common phone): the Lab "More" menu (ten links, each 150×44, nothing cut), the Predictions record
  card and the Soccer pages are clean. One fault found and fixed: the empty Watchlist's suggestions made the page 16 px
  too wide.
- **Targets**: Remove on Compare and the "what this means" marks are 44 px without relying on a touch query.
- **Audit**: 48 screens × 390, 375, 360 with fixture data, all clean; baselines rewritten.
- **Re-run after Design PR 218 and Lab Core PR 223 merged (v1.126)**: 48 screens × 390, 375, 360, all clean. The
  Filters popover fits at 360 px with 44 px targets; the detail opens as this bottom sheet on phones (the 500 px drawer
  is desktop only); the five Home cards fit. One regression fixed here: Trends' "Show NBA" button was squeezed to
  30 px. The audit's page-end check no longer counts buttons inside a closed fold (a false alarm on History at 375).

## Pass on v1.130 (Dec 9, msg-21): Lighthouse, sticky Filters

Lighthouse, phone preset (slow 4G, 4× CPU), local server with the repo's stand-in feeds. The live site is not reachable
from the test machine, so these are local figures, three runs each.

| Page | Before | After | What moved |
|---|---|---|---|
| Home `#/` | 53–56 | 84–87 (two of eight runs fell back to about 60, when a block of Home's own content outgrew the splash text) | LCP 11.2 s → 0.7 s |
| Lab `#/lab` | 54–55 | 83–85 | LCP 11.2 s → 0.7 s; layout shift 0.13 → 0.08 |
| Predictions `#/predictions` | 52–56 | 84–87 | LCP 10.2 s → 0.7 s |

- **Why it was slow.** The page itself drew in about 0.6 s, but only after all 19 script bundles (about 1.5 MB) had
  arrived, so on a slow phone the first real text waited some ten seconds behind grey bars.
- **What changed.** The instant splash in `index.html` now names the page that is opening (Home, the Lab,
  Predictions): its real title and its one-line description, in place of the grey heading bar. Copy only, no data.
  The first meaningful paint no longer waits for the scripts. Shared file, additive: `index.html` (splash style and
  one inline script).
  Home's splash title and date landed on main from the Landing+Home thread while this was in review; theirs is kept
  for Home, with one line of description added under its date, and this one covers the Lab and Predictions.
- **Lab strip** holds its final height from the first paint (the "More" button made it 6 px taller a moment later and
  shifted the page three times).
- **Shell sweep** (`shell.js`, scroll rows and wide tables) measures everything first and changes after. No score
  gain on its own (the cost is the page's first full layout), kept because it stops repeated layouts on later sweeps.
- **Not at 90, and why.** Blocking time is 500–750 ms: every bundle is parsed and run on every page (soccer alone is
  427 KB of source and runs on Predictions). Getting past 90 needs the sport bundles loaded only on their own pages,
  which is a change to the build groups and the router (Main). The Lab's remaining shift (0.08) is its "glance" tiles
  collapsing and "Try" appearing later (Lab Core).

Also in this pass:
- **Prop Board on a phone**: the Filters and Columns row stays at the top while the cards scroll; the open Filters
  panel scrolls inside itself so Reset and Show stay in reach. Cards with the compact chart and the bottom-sheet
  detail are unchanged from v1.130. Tests: `node tests/mobile/sheet.test.js` (8).
- **Page titles below 400 px** scale with the screen: "COMPETITIONS" at 48 px was wider than a 360 or 375 px screen.
- **390 px checks**: Lab strip scrolls with fades and ends in More; sport pills not clipped; units figures whole; Top
  plays cards show the last-10 bars in full (they fit, so no L5 fallback was needed), labels 12 px or more.
- **Audit**: 48 screens × 390, 375, 360 with fixture data, all clean; baselines rewritten.
