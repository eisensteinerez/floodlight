# Prompt 4: delivery and performance, report (2026-12-08)

## In plain words

A signed-out visitor used to download the whole app (84 scripts, 933 KB of compressed JavaScript) and start 87 calls
to outside feeds behind a landing page they couldn't get past. Now they get two small bundles (32 KB on the wire) and
no outside calls. Signed-in members get 18 bundles instead of 84 files. The bundles are kept for a year and taken
straight from the browser cache on the next visit, and static files never wait behind slow data requests. Nothing on
screen changed. 95 of 96 screenshots are pixel-identical to `main`, and the one exception is explained below.

## Numbers, before and after

They were measured the same way both times (`tests/perf/measure.js`, Chromium 390 × 844, local server). The "before"
column is from `docs/perf-baseline.md`.

| Signed out (landing) | Before | After |
|---|---|---|
| Requests | 193 | **11** |
| Site files | 91 | 5 |
| Outside-feed calls | 87 | 3 (the theme font only) |
| JS on the wire | 933 KB gzip | **32 KB** (brotli); 36.5 KB gzip, against a 250 KB budget |
| CSS on the wire | 142 KB in 6 files | 106 KB in 2 files |
| Bytes, first visit | 1,219 KB | **146 KB** |
| Bytes, second visit | 158 KB (90 files asked again) | **4.9 KB** (bundles from the cache, nothing asked) |
| Lighthouse mobile performance | 56 / 56 / 56 | **98 / 99 / 92** |
| First contentful paint (Lighthouse) | 9.0 s | 1.4 to 2.6 s |
| Largest contentful paint (Lighthouse) | 10.3 s | 2.1 to 2.7 s |

| Signed in (Home) | Before | After |
|---|---|---|
| Site files | 91 | 21 (18 scripts, 2 stylesheets, the page) |
| JS on the wire | 933 KB | 694 KB (brotli); 807 KB gzip |
| Bytes, second visit | 156 KB | 6.5 KB |
| Lighthouse mobile performance | 59 / 50 / 52 | **75 / 78 / 77** |

Both acceptance targets are met. Signed-out JS is under 250 KB gzipped. The request count is 11 of 193, well under half.
The Lighthouse score rose by 36 to 43 points against a target of 20.

Lighthouse ran with no network in the test browser, so fonts and outside feeds failed straight away in both runs.
The live site will score lower in absolute terms, but the gap between before and after should hold.

## What changed, by commit

1. **The baseline** is in `docs/perf-baseline.md`, with `tests/perf/measure.js`.
2. **The inline soccer app and styles moved out of `index.html`, unchanged.** The 3,860-line inline soccer app is now
   `soccer.js`, and the 1,080 lines of inline `<style>` are now `base.css`. Both sit in the same place in the page and
   are in `PUBLIC_FILES`.
3. **A visual regression check, `tests/visual/compare.js`.** It covers 8 screens in 6 themes at 1440 and 390 px:
   landing, Home, Live, Lab, Predictions, a match centre, Settings and /lab on its own. Each screen is compared
   between a git ref and this tree, with stand-in feeds and a fixed clock. A screen fails when more than 0.2% of its
   pixels differ.
4. **Theme tokens now live only in `tokens.css`.**
   - Every root token declaration in `base.css`, `theme.css` and `arena.css` was switched off one at a time and
     checked in all six themes, with the system set to light and to dark, and with and without high contrast.
   - 239 of them never changed anything, so they were removed. The 30 that still mattered moved to the top of
     `tokens.css` in their old order: the pitch colours, type sizes, spacing steps, sidebar width, the `--t-*` aliases
     and `--label`.
   - `tests/visual/tokens.js` compares 11,280 token values in 48 states against `main`, and none differ.
   - lab.html no longer defined tokens before this change.
5. **The service worker.**
   - Built files are taken from its cache first, because their names change whenever their contents do.
   - Each build gets its own cache name, and the old cache is removed.
   - The signed-out files are kept at install.
   - Everything else is still fresh first with the 4 s fallback. offline.html and notification handling are unchanged.
6. **A Lab fix.** A cold `#/lab/props` load used to lose its open tool when `/api/me` answered after the Lab had drawn.
   That always happens with deferred scripts, and on the live site it happens whenever `/api/me` is slow.
7. **The build and the delivery** (`tools/build.mjs`, `bundles.py`, `server.py`, `dist/`).
   - **Bundles.** The 85 classic scripts become 18 bundles in their current page order, and each sport keeps its own
     bundle. They are minified with esbuild, which leaves top-level names alone. They load with `defer`, are named
     after a hash of their contents, and have sourcemaps that point at the original files.
   - **Error isolation.** 72 files that declare nothing at the top level are wrapped so an error in one stops only
     that file, as before.
   - **Load timing.** `document.readyState` reports "loading" until `DOMContentLoaded`, as it did for plain script
     tags. Without that, the "Some data delayed" notice landed in the wrong header row and pushed the page sideways at
     1024 px. The a11y and growth suites caught it.
   - **Stylesheets.** Two stylesheets, in the final order that `fx.js` arranges.
   - **The page each visitor gets.** The server sends `dist/landing.html` to a signed-out visitor on the members-only
     site. That page has the boot bundle plus Plans, the policies and the install script. Members, and the open
     server, get `dist/index.html`.
   - **Caching and compression.** Built files are served `public, max-age=31536000, immutable`, as brotli (written by
     the build) or gzip. The page and `sw.js` stay `no-cache`. Every response now also carries
     `X-Content-Type-Options: nosniff` and `Referrer-Policy: strict-origin-when-cross-origin`. No CSP was added.
   - **Out-of-date builds.** If a source file changes after a build, the server notices and serves the plain files
     until someone runs `node tools/build.mjs`. `tests/test_bundles.py` fails in the meantime, so the site never runs
     stale code. CLAUDE.md now says to rebuild.
   - **Version check.** `/api/version` also moves when a new build is made.

## Tests

| Suite | Result |
|---|---|
| `tests/ui_dec8/p4_delivery.test.js` (new) | 9 passed |
| `tests/test_bundles.py` (new) | 9 passed |
| pytest, everything | 295 passed |
| Node unit tests | core 8, correlation 10, labcore 27, market 37, markets_feed 13, parlay_relate 27, record_widget 13, soccer_rank 13: all passed |
| Browser suites | p3 4, p2 8, a11y 16, lab 16, daily 9, growth 15, u1 20, u2 13, u3 11, u4 17, u5 13, u6 9, u7 12, u8 11: all passed |
| Visual check | 95 of 96 identical |
| Token check | 0 of 11,280 differ |

What the new p4 tests cover:

- A signed-out visitor loads only the boot and public bundles. The landing page, the sign-in dialog, Plans and a policy
  all work, with no outside calls.
- Members get every bundle in page order.
- Built files are immutable and come from the cache on the next visit.
- With 6 slow API requests holding every thread, the page loaded in about 0.3 s, while a 7th API request waited
  7.4 s.
- The service worker uses a cache named after the build and opens offline.
- "Floodlight was updated" still appears when the version changes.

**The one visual miss.** The match-centre screen in Chrono at 1440 px differs between runs because of the live score
ticker. Loaded four times each, the old site drew no ticker on one load and the new site drew it every time. This is a
race that already exists in the old code, not something this change introduced.

**The Lab.** p3_parity checks it standalone, inside the site and in the Discord embed, and ui_lab checks it too. All of
those pass. lab.html still loads its own files, as before.

## Not done, and why

- **Sports are not loaded on first use.** Each sport has its own bundle, but members still load all of them when the
  page opens. Home, Predictions and the search all call every sport's code as soon as they start. Loading a sport only
  when it is opened would change how those screens start up, and the prompt rules out behaviour changes.
  Signed-out visitors, the main target, already skip every sport.
- **No unused CSS was removed.** Many class names are built in JavaScript, so there was no way to prove a rule is
  never used.
- **Render runs no build.** `dist/` is committed, and Render serves it as it is.

## Found along the way (open issues)

- **High contrast never changed the three colours base.css meant it to.** Its token overrides were always beaten by
  tokens.css. They were removed because they had no effect. If high contrast should change those colours, that needs
  its own decision and work.
- **A signed-out visitor who opens the site offline now gets an empty page.** Before, they got the full app with no
  data behind it. Signed-in members are unaffected.
- **The 1024 px header has no room for the "Some data delayed" notice in its first row.** It is fine where it belongs,
  in the second row, which is where it is again now.

## Design skills

None were loaded. Nothing visible changed, and the screenshots were compared pixel for pixel instead.
