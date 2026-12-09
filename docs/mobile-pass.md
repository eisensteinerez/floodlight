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
- a text field is under 16 px.

It also compares each screen with its baseline in `tests/mobile/baseline/` and says "look" when more than 3% of the
pixels moved. `--update` writes the baselines again; `--out DIR` saves full-page screenshots.

Run it again after another thread's pages merge, fix what it reports in `mobile.css`, then `--update`.

`node tests/mobile/tabbar.test.js` checks the bar's behaviour and the installed-app files.

## Changes to shared files (smallest possible, all additive)

- `shell.js`: the five tabs, their actions (`data-shell="props|games|search|signup"`), the sheet's first row, and which tab is lit.
- `search.js`: one selector (`[data-sport]` to `button[data-sport]`). The page's root element carries `data-sport`, so every press outside the search counted as "a sport was chosen" and reopened it.
- `fx.js`, `tools/build.mjs`, `server.py`, `index.html`: `mobile.css` joins the stylesheets, last.
