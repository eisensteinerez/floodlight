# Mobile pass (390 and 360 px)

Owner: the Mobile thread. Scope: the bottom tab bar, responsive rules and the installed app. Everything here lives in
`mobile.css` (loaded last), a few lines of `shell.js` for the tab bar, and `tests/mobile/`.

## What a phone gets

| Piece | Where | Notes |
|---|---|---|
| Bottom tab bar | `shell.js` (the bar and its sheet), `mobile.css` §1 | Home, Props, Games, Search, Account. Docked to the bottom edge, 56 px plus the home-indicator inset, 44 px targets, the lit tab in amber (`--accent`). Games wears the icon of the sport it opens and the live count. |
| Account sheet | `shell.js` `drawSheetMe`, `mobile.css` §2 | A bottom sheet: the member (or Log in / Create account), then Parlays, Predictions, Live and the rest, then the sports. |
| Search | `shell.js`, `mobile.css` §3 | The Search tab opens the existing search. Results fill the screen down to the bar; a second press closes them and returns to Home if that is where you were. The top bar's magnifier is hidden on phones. |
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

- `shell.js`: the five tabs, their actions (`data-shell="props|games|search|signup"`), the sheet's first row, and which tab is lit.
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
