# Design benchmark: PickFinder, Rotobot and peers vs Floodlight

2026-12-08. Step 0 of the design thread: what makes the leading prop-research tools feel premium, where Floodlight
falls short, and the 10 gaps worth closing first. No code changed in this step.

## How this was gathered

- **Competitor screenshots could not be taken from the build machine.** Its network policy blocks pickfinder.app,
  rotobot.ai, outlier.bet, propscash.com, rithmm.com and linemate.io (every request ends in `ERR_TUNNEL_CONNECTION_FAILED`;
  the live Floodlight site and the ESPN feeds are blocked the same way). The competitor notes below come from each
  product's own landing page and documentation, read as text, and from published descriptions. Nothing here is copied
  from their branding. If real side-by-side screenshots are wanted, they can be taken in Erez's own Chrome.
- **Floodlight screens** were captured on this branch with the test stand-in data (`tests/ui_stub.js` plus a five-line
  NBA board and LeBron James's game log), Night Match theme, at 1280×800 and 390×844. They are in `docs/design/current/`.

Sources: [PickFinder](https://www.pickfinder.app), [PickFinder docs: Analyzing stats](https://pickfinder.gitbook.io/pickfinder/player-page/analyzing-stats),
[PickFinder docs index](https://pickfinder.gitbook.io/pickfinder/llms.txt), [Rotobot](https://rotobot.ai),
[Props.Cash NBA dashboard](https://propsdotcash.beehiiv.com/p/propscash-newsletter-new-nba-feature),
[Outlier (App Store)](https://apps.apple.com/app/id6443885102), [Linemate screens](https://screensdesign.com/showcase/linemate-find-your-next-bet),
[PFF prop tool](https://www.pff.com/news/introducing-the-new-pff-player-prop-tool).

## What the bar looks like

| Product | What it leads with | What makes it feel premium |
|---|---|---|
| **PickFinder** | A props board "ranked by hit rate" and an in-depth player page | The player page is one dense research surface: a bar graph of the last 5 to 15 games and the season against the line, an opponent filter that starts on the next opponent, a depth chart with injury status, a 15-game log, season, home and away and vs-opponent averages, defense vs position, team rankings, line movement with timestamps, and injuries that can filter games out. Clicking a stat swaps the chart. |
| **Rotobot** | "Every prop on the slate, ranked by hit rate" as a table (Player, Last 10, Hit rate, Matchup), game sims, and swipe cards | Each card carries exactly three things: L10 hit rate, a matchup score and the best price with the book named. Verdicts are one word ("Notable", "Strong"). Factor tags (Matchup: Tough, Trends, Game script, Usage) explain a pick in four chips. |
| **Props.Cash** | A sortable dashboard, one row per player and prop | Columns in a fixed order: line, projection, difference, streak, position, **D vs Pos rank (1-30)**, then hit rates for season, L20, L10, L5, vs opponent and last two seasons. Green for a positive trend, red for a negative one. Sort by any column. |
| **Outlier** | Supporting stats against the line, splits (road, after a loss, vs team), EV feed | Filters for stats, matchups and injuries; line-movement charts; one hit-rate view as the main screen. |
| **Linemate** | Trend cards packed with context | Very dense single scroll; advanced items (opponent ranks) gated with an in-place prompt. Reviewers find it too dense on small phones, which is the trap to avoid. |
| **PFF** | Highest-probability props first | Every prop backed by hit rates, a matchup grade, usage trend and a projection; best price across books. |

### The common patterns

1. **Information density.** The first screen of a player page shows the line, the hit rates and the chart. The name and
   photo take one compact row, not half the screen.
2. **Hit-rate bars against the line.** L5, L10, L20, H2H (vs this opponent) and season, side by side, each a short bar
   with the fraction (7/10) and the percentage, coloured over or under. The same windows appear as chips in the board.
3. **Game log vs the line.** A bar per game, the line drawn across it, bars that cleared it in one colour and misses
   in another, opponent and date under each bar. A slider or stepper moves the line and the hit rates update live.
4. **Matchup.** Opponent rank vs position for the stat (1-30), shown as a single number with a colour, next to the hit rates.
5. **Filters.** Sport, stat, book and window at the top of the board, all one tap, with saved views.
6. **Typography.** One sans family at app sizes, bold only for the figures that matter, tabular numerals everywhere.
   No poster headlines inside the app; display type is kept for the landing page.
7. **Cards.** Flat surfaces, 12 to 16 px corners, hairline borders, no glow. Colour lives in the data (bars, chips),
   not in the chrome.
8. **Colour.** One brand accent for selection and the primary action; green and red for over/under and hit/miss,
   toned down so a full table is readable.
9. **Loading.** Skeleton rows the same height as the real rows, so nothing jumps.
10. **Mobile.** The table becomes a card per prop with the same chip row, never a squeezed table.

## Floodlight today

![Current screens, 1280 and 390](current/before-sheet.png)

Individual shots: `current/home-*.png`, `current/player-*.png`, `current/lab-*.png`, `current/predictions-*.png`,
`current/match-*.png`.

What already matches or beats the bar (keep it): the Prop explorer table already has L5/L10/L20 columns, supported edge,
an A-D evidence grade and the provider; the research panel has a game-by-game chart with a movable line, splits, line
history and a provider comparison; the player page has a "Tonight's line" card (U8); the record is honest (sample
tiers, calibration, beat-the-close); loading, late and failed data are handled (U2).

## Gap list

| # | Gap | Where | Impact |
|---|---|---|---|
| 1 | **The player page's first screen is a poster.** At 1280 the name is set at ~90 px display type and the photo, chips and four action buttons fill the screen; the line card starts at y≈680 and the hit rates and chart are below the fold. At 390 the line card is at y≈650. | `basketball.js` `bbPlayerHero`, `profile.js`, `pages.css` | Highest: this is the money screen. |
| 2 | **No hit-rate bars on the player page.** L5/L10/L20/vs-opponent/season against tonight's line exist only as numbers in the Lab table, never as the bar strip every competitor leads with. | `linecard.js`, `profile.js` | High |
| 3 | **No game-log-vs-line chart on the player page.** The research panel has one with a movable line; the player page shows "Points, last 10" without the line. | `profile.js`, `propx.js` (reuse) | High |
| 4 | **The board's hit rates are plain text.** "60% 3/5" in muted grey with one green value; no colour scale, no chips, no H2H or season column; at 390 the table collapses into a stack of unlabelled numbers. | `propx.js`, `pages.css` | High |
| 5 | **Poster type inside the app.** Syne at 800 weight for page titles ("Today", "Prop explorer", "Predictions", player names) reads as a magazine, not a tool, and pushes content down. | `tokens.css` `--title-size`, `pages.css` | High (whole app) |
| 6 | **Radii and pills everywhere.** 36 px card corners, 22 px tiles and pill buttons on every control. Nested elements don't follow nested radii; it looks soft and toy-like next to the 12-16 px of the research tools. | `tokens.css` radius tokens, `themes.css` | Medium-high |
| 7 | **Home has four bands of chrome before any content** (header, ticker, sport chips, delay notice) and then a 90 px "Today"; top plays and the record are not in the first screen. | `home.js`, `shell.js`, `pages.css` | High |
| 8 | **Predictions opens with a six-item help panel** above the board on every visit until dismissed; at 390 the first pick is three screens down. | `predictions.js`, `pages.js` `flHelp` | Medium |
| 9 | **No one card, chip, stat bar or table component.** Each page styles its own (`.pr-*`, `.px-*`, `.lc-*`, `.gx-*`), so sizes, padding and colours drift between screens. | `themes.css`, `pages.css` | Medium (enables 1-8) |
| 10 | **Numerals are not tabular** in most places (scores, percentages, lines), so columns wobble, and over/under and hit/miss have no shared semantic colours (gold/grey in Night Match, blue/peach in Team Colors). | `tokens.css` | Medium |

Not closable without a new data source (deferred by the owner, so left out rather than faked):
- **Defense vs position (opponent rank 1-30 for the stat).** No feed the app reads gives a per-position allowed figure.
  The matchup block will show what the app can compute from loaded game logs (Prompt 10, item 2) and say so.
- **Depth charts, confirmed lineups, snaps** (also noted as not read in the vault, PR 53 and PR 55).

## The 10 to close first, in order

1. Design system v2: tokens for type scale, spacing, radii, elevation, semantic over/under/hit/miss, tabular numerals;
   one card, chip, stat bar, table and skeleton; an admin-only `#/styleguide`. (Gaps 5, 6, 9, 10)
2. Player page: compact header, the line card first, hit-rate strip, game log vs line chart with a line slider,
   then context. (Gaps 1, 2, 3)
3. Prop explorer: hit-rate chips coloured against the line, H2H and season columns, stat filter chips, a real card list
   at 390. (Gap 4)
4. Home: one compact "Today" header, top plays and the record summary in the first screen. (Gap 7)
5. Predictions: the help panel collapsed to one line after the first visit; the board first. (Gap 8)
6. Match centre and prediction card in the new card and stat-bar components.
7. Landing: hero with a real prop card, feature grid, honest record, one CTA.

## Direction (for the redesign)

- **Product.** A research desk for people checking a player line or a match before it starts.
- **Character.** Exact, nocturnal, quick to read.
- **World.** A stadium at night under floodlights: dark graphite stands, one hard gold light, the scoreboard.
- **Moments.** The game-log-vs-line chart on the player page and the line card. Colour is spent there and in the hit-rate chips; the chrome stays graphite.
- **Signature.** *The line*: one thin gold rule that marks the prop line wherever it appears (chart, hit-rate bars, slider, line card). Nowhere else uses it.

Brand kept: the Floodlight name and dot, Night Match's gold `#F5C451` as the one accent, Manrope for the interface.
The six themes stay; the new components read each theme's tokens, so every theme gets the denser layout in its own colours.
