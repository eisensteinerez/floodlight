# Floodlight premium redesign v3 (Dec 13 2026): director's contract

Brief: Erez's master directive "Floodlight: complete premium product redesign" (Dec 13 2026, 28 parts). This round builds
on redesign v2 (`docs/redesign-v2.md`, branch `claude/project-thread-u5an6y`) and does not undo it. v2's contract,
chart API, statistical wording rules and loading rules all still apply; this file adds what changed and who owns what.

Production: v1.169 (Dec 11). Main: v1.169. Development branch for this round: `claude/project-thread-n6nado`.
Nothing is merged into main or deployed without Erez's go-ahead.

## What changed from v2
- **Palette back to Stadium Gold.** The brief keeps Stadium Gold as the identity and gives the values. tokens.css now
  holds them: app `#080A0F`, page `#0B0E15`, surface `#10141D`, elevated `#151B27`, control `#1A2130` (`--control`),
  hover `#20293A`, borders `#252D3B` / `#344155`, text `#F5F6F8` / `#A8B1C2` / `#8490A5`, gold `#EBC66D` (bright
  `#F4D47F`, hover `#F7DA8B`, subtle `rgba(235,198,109,.10)`), green `#22D3A0` (`#3DE0B0` / `#078B69`), red `#FF6269`
  (`#FF787D` / `#C93647`), blue `#659EFF`, warning `#F6B84B` (`--warn`). Bars: hit `#3BDEAF → #19C797 → #078B68`, miss
  `#FF696F → #F34F5A → #CC3543` (`--fl-hit-top/-mid/-bot`, `--fl-miss-top/-mid/-bot`). Label in Settings: Stadium Gold.
- Everything reads tokens. No hex colours in component CSS or JS (use `var(--…)`); no purple; no glows.

## Rules for every workstream
- Work only in your own worktree. Commit source files only, **never `dist/`**, never run `node tools/build.mjs`.
- Only edit the files you own (table below). Need a change elsewhere? Put it under "Requests" in your final report.
  Exception: a new stylesheet or script may be registered with a one-line addition each to `index.html`,
  `tools/build.mjs` (CSS list or the right GROUP) and `PUBLIC_FILES` in `server.py`.
- One commit per section, clear message, ending with
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and
  `Claude-Session: https://claude.ai/code/session_017Y7hysRFTQwogpritVFgiC`.
- 12 px text floor, tabular numbers on changing figures, 44 px touch targets on phones, visible focus, reduced motion.
- Never invent data: no fake games, scores, live dots, users, testimonials or accuracy. Missing data is said plainly.
- Keep every working feature, API, saved setting (localStorage keys), auth, billing, legal and age wording.
  The 18+/21+ wording and the gold "Floodlight" comparison bar are open decisions for Erez: do not change them.
- Look at what you build with `tests/redesign/shoot.js` (stand-in feeds plus real Dec 12 player logs). Check 1440, 1024,
  390 and 320 at least. Save your final screenshots to `/mnt/project-files/design/premium-v3/<area>/` as
  `<screen>-<width>-before.png` / `-after.png`. `/mnt/project-files` is a network mount: use a trailing slash, never
  search the whole folder, and re-read a file about ten seconds after writing it.
- Run the tests that cover your files and update any whose expectation you changed on purpose, saying why in the commit.
  Never delete coverage to get green.
- Design skills: frontend-design, ui-ux-pro-max, web-design-guidelines, unslop, design-system, design-critique, ux-copy,
  dataviz, accessibility-review. Apply them; name them in your report.

## File ownership (round v3, batch 1)
| Workstream | Owns |
|---|---|
| Director | `tokens.css`, `docs/premium-v3.md`, `index.html`, `tools/build.mjs`, `server.py`, `dist/`, merges |
| W1 Identity, shell and polish (brief parts 5, 13 nav, 17) | `rd-base.css`, `themes.css`, `theme.css`, `base.css`, `arena.css`, `pages.css`, `rd-shell.css`, `shell.js`, `rd-mobile.css`, `mobile.css`, `icons/`, `settings.js`, `guide.js`, `states.js` (visuals only), `fx.js` |
| W2 Graph engine and DNP (parts 6, 19C) | `flchart.js`, `flchart.css`, `share.js`, `kit.js`, `lab.py` (game log and schedule join only), `tests/redesign/chart_*`, `tests/test_lab_*.py` |
| W3 Player research workspace (parts 7, 8, 13.1, 19A/B) | `lab.html`, `labresearch.css`, `labskin.css`, `labsplits.js`, `labpage.js`, `meter.js`, `tests/redesign/lab_*`, `tests/design/lc*`, `tests/design/d23_lab_chart.test.js` |
| W4 Live and Match Centre (part 12) | `live.js`, `matchcentre.js`, `matchday.css`, `cards.js`, `broadcast.js`, new `rd-live.css` |
| W5 Lab home, search, compare, watchlist (part 11) | `labhub.js`, `search.js`, `labtools.js`, `labdesk.js`, `labtrends.js`, `recent.js`, new `rd-lab.css` |
| W6 Trust, definitions and record (part 15) | `statread.js`, `recordmath.js`, `recordcard.js`, `record.js`, `predrecord.js`, `history.js`, `predictions.js`, `predboard.js`, `evidence.js`, `docs/definitions.md` |
| W7 Home, Prop Board and members (parts 9, 10, 16.5) | `home.js`, `rd-home.css`, `labboard.js`, `boardcore.js`, `propx.js`, `rd-board.css`, `members.js`, `pricing.js`, `plan.js` |

Batch 2 (after merge): independent QA (part 22), product simplification (part 18), mobile sweep (part 13) and the
functional test matrix (part 23). Their findings go back to the owners above.

## Batch 1 results and new shared rules (Dec 13, director)
- **Threshold colour:** gold (`--fl-line*` in tokens.css). Part 5 reserves gold for the selected threshold.
- **DNP rule:** "L10" means the last ten games played. Games the team played without the player come from the team
  schedule (`lab.py`, field `missed`, entries `{v:null, dnp, status, reason}`) and are drawn beside them as DNP by
  `flChart.withMissed(games, missed, {latest})`; they never count in rates, averages or medians.
- **Decimal rule:** every value of one stat in one view has the same decimals (`flChart.decimals`/`fmtValue`); averages
  always one decimal (`flChart.avg`, `flRead.dec1`); innings in thirds (`flChart.innings`, `notation:'innings'`).
- **One model estimate:** `flRead.estimate` is the only path to a prop's "Model estimate" (meter, then the calibration
  map, Over + Under = 100 %). The 65 % vs 61 % Siakam mismatch was the Lab skipping calibration. Full audit:
  `docs/definitions.md`. Game forecasts keep "Floodlight chance" (a different, market-blended number).
- **Formatter:** `flFmt` (fmt.js) for `ago`, `plural`, `vs`/`matchup` ("vs" home, "@" away), times with zone, dates.
- **New chart options:** `team`, `notation`, `decimals`, `foot`, `lineReset`, `api.reset()`, `flShare.research(r, format)`.
- **Shared UI:** `.fl-btn` states, `.fl-pop` + `flPop.bind`, `flToast(text,{action})`, `.fl-empty` + `flEmpty`, `.fl-sheet`
  + `flShell.lock()` (rd-base.css header documents them).
- **Bundles:** the Transfer window loads on first use (LAZY); first load must stay under 850 KB gzip.
