# Live verification, 2026-12-08 (signed out only)

The full signed-in run (`tests/live/live.test.js`) is waiting for a test account. The cloud build machine can't reach
the live site, so this first baseline was taken signed out, read-only, in the owner's in-app browser at about
05:40 UTC, right after the deploy of PR 81 (`/api/version` 1796706958).

## Checks that work signed out

| Check | Result | Finding |
|---|---|---|
| pr62-grading-status | ✅ pass | Last run 11 min before the check, by GitHub; last grade 1 h 4 min before; 0 pending; storage "database"; no errors. Matches 41-17, props 43-32 (1 void). |
| pr71-landing-phone | not run | Needs a phone-sized window; the harness does it. |
| Everything else | waiting | Needs the test account. |

## Baseline: one signed-out load of `/`

- `DOMContentLoaded` 3.44 s, `load` 3.45 s. 250 requests. The 78 site files were all revalidated (cached copies,
  0 bytes moved) and the slowest took 2.98 s, because every file is `Cache-Control: no-cache` and is checked again
  on every load.
- **Third-party calls made by the browser while signed out:** `site.api.espn.com` 51 (the scoreboards, slowest
  261 ms), `a.espncdn.com` 105 logos (slowest 1.09 s), `images.fotmob.com` 2, `fonts.googleapis.com` 1. A signed-out
  visitor only sees the landing page, but the soccer app behind it loads every league's scoreboard and logos anyway.
- **Same-origin API calls that failed:** 8, all **401** because the visitor isn't signed in: `/api/fm/league` ×2,
  `/api/kalshi/events` ×2, `/api/box/cards`, and `/api/img/team` ×5 (each about 1 s). `/api/me` ×2 and `/api/version`
  answered 200 in about 0.1 s.
- No CORS failures in this run. The calls that hit them in the review need a signed-in page.

Over 2 s: only static revalidations (slowest 2.98 s). No API call took over 2 s.

These numbers are the "before" for Prompts 4 (delivery), 5 (data layer) and 11 (logged-out preview).
