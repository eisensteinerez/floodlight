# Delivery baseline (Prompt 4), 2026-12-08

The numbers below are the "before" for Prompt 4. They come from two sources.

1. **The live site.** `docs/live-verification-2026-12-08.md` has one signed-out load of the live site, taken in the
   owner's browser.
2. **This branch on a local server.** The measurements were taken before any Prompt 4 change, with the commands at
   the end of this file. The cloud build machine can't reach the live site.

## Live site, signed out (from docs/live-verification-2026-12-08.md)

- **Requests:** 250 in total. The 78 site files were each checked again on every load, because every file is served
  `Cache-Control: no-cache`. The slowest of those checks took 2.98 s.
- **Third-party calls:** 51 ESPN scoreboards, 105 ESPN logos, 2 FotMob images and 1 font request. The visitor only
  sees the landing page, but the soccer app behind it loads anyway.
- **Timing:** `DOMContentLoaded` 3.44 s and `load` 3.45 s.

## Local server

The page was loaded twice in Chromium at 390 × 844. "Signed out" means the members-only hosted mode. "Signed in"
means the app opened on Home.

| | Signed out (landing) | Signed in (Home) |
|---|---|---|
| Requests (all) | 193 | 188 |
| Site requests (static + API) | 106 (91 + 15) | 97 (91 + 6) |
| Third-party requests attempted | 87 | 91 |
| Script files | 84 | 84 |
| JS, raw | 2,750 KB | 2,750 KB |
| JS, gzipped on the wire | **933 KB** | 933 KB |
| Stylesheets | 6 | 6 |
| CSS, raw | 697 KB | 697 KB |
| CSS, gzipped on the wire | **142 KB** | 142 KB |
| Site bytes transferred, first visit | 1,219 KB | 1,216 KB |
| Second visit: files revalidated (304) | 90 of 91 | 90 of 91 |
| Second visit: files taken from the cache unasked | 2 | 1 |
| Second visit: bytes transferred | 158 KB | 156 KB |

Index.html also carries a 1,080-line inline `<style>` and the 3,860-line inline soccer app. Both are counted in the
HTML, not the JS or CSS rows above.

### Lighthouse 12.8.2, mobile, performance only

Each page was run three times. The test browser has no network, so fonts and outside feeds fail at once. Lighthouse
simulates a slow 4G phone.

| | Score | First contentful paint | Largest contentful paint | Total blocking time | Speed index | Page weight |
|---|---|---|---|---|---|---|
| Signed out, `/` | **56 / 56 / 56** | 9.0 to 9.1 s | 10.2 to 10.5 s | 60 to 110 ms | 9.0 to 9.1 s | 1,283 KB |
| Signed in, `/#/home` | **59 / 50 / 52** | 5.3 to 6.6 s | 10.0 to 10.1 s | 10 to 80 ms | 5.3 to 6.6 s | 1,280 KB |

Lighthouse 12 no longer reports "time to interactive". Total blocking time and the paint times stand in for it here.
The local "ready" times are also recorded: the landing was drawn 435 ms after the visit started, and Home was usable
after 588 ms. Those times are on a fast machine with no throttling.

## How to repeat

```
node tests/perf/measure.js landing    # signed out, hosted mode
node tests/perf/measure.js app        # signed in (open server), Home
FLOODLIGHT_BUNDLES=0 node tests/perf/measure.js landing   # after Prompt 4: the unbundled files
lighthouse http://127.0.0.1:<port>/ --only-categories=performance --form-factor=mobile \
  --chrome-flags="--headless=new --no-sandbox --host-resolver-rules='MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'"
```

## Dec 9, 2026 (main at v1.51): Predictions moved to first use, a first-load budget

The Predictions page (`evidence.js`, `predictions.js`, `predboard.js`) is now a `LAZY` bundle like the Lab: it loads
when Predictions opens, or once the browser is idle after the first screen. The Lab's charts were already in the lazy
Lab bundle (there is no chart library; charts are drawn as SVG by `labdesk.js`, `labtools.js` and `propx.js`).
`tools/build.mjs` now fails the build when the first load passes 850 KB gzip.

| | Before (v1.51) | After |
|---|---|---|
| First load, JS | 829.9 KB gzip, 18 files | 783.3 KB gzip, 19 files |
| On first use (Lab, Predictions) | 112.2 KB gzip | 159.9 KB gzip |

Lighthouse 13, `node tests/audit/lh.mjs OUT --routes '#/,#/lab,#/predictions' --themes floodlight [--desktop]`, local
server, outside feeds unreachable. Phone is Lighthouse's simulated slow 4G with a 4x slower CPU.

| | Phone before | Phone after (2 runs) | Desktop after |
|---|---|---|---|
| Home `#/` score | 92, 96 | **98, 98** | **100** |
| Home first contentful paint | 0.64 s | 0.65 s | 0.18 s |
| `#/lab` score | 99, 99 | **96, 98** | **92** |
| `#/lab` first contentful paint | 0.64 to 0.71 s | 0.79 s | 0.16 s |
| `#/predictions` score | 82 | 79, 79, 82 | 97 |

`#/predictions` on a phone loses most of its points to a layout shift in the Games panel (`#pdPanel-games`, CLS 0.1 to
0.29), the same before and after the split. Filed with the Predictions thread. `#/lab` on desktop scores 92 because its
largest paint (1.8 s) waits for the market boards.
