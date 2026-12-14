# Changelog

What changed on Floodlight, newest first. Each version is a tag on main; `scripts/rollback.sh v1.<n>` goes back to one.

## v1.172 · 14 December 2026

The site takes on the Floodlight Scout look. The player page opens on a stadium-photo banner in the team's colour, with
gold stat tabs and one row of centred sample tiles. The Lab's tabs are an underlined bar with icons, and Home shows
today's games first, as wider cards with a Preview, Game feed or Recap link.

Pull requests: [#275](https://github.com/eisensteinerez/floodlight/pull/275)

Before: [scout-home-1440-before.png](docs/releases/v1.172/scout-home-1440-before.png), [scout-home-390-before.png](docs/releases/v1.172/scout-home-390-before.png), [scout-player-1440-before.png](docs/releases/v1.172/scout-player-1440-before.png), [scout-player-390-before.png](docs/releases/v1.172/scout-player-390-before.png), [scout-propboard-1440-before.png](docs/releases/v1.172/scout-propboard-1440-before.png), [scout-propboard-390-before.png](docs/releases/v1.172/scout-propboard-390-before.png)

After: [scout-home-1440-after.png](docs/releases/v1.172/scout-home-1440-after.png), [scout-home-390-after.png](docs/releases/v1.172/scout-home-390-after.png), [scout-player-1440-after.png](docs/releases/v1.172/scout-player-1440-after.png), [scout-player-390-after.png](docs/releases/v1.172/scout-player-390-after.png), [scout-propboard-1440-after.png](docs/releases/v1.172/scout-propboard-1440-after.png), [scout-propboard-390-after.png](docs/releases/v1.172/scout-propboard-390-after.png)

## v1.171 · 14 December 2026

Floodlight has a new look: Stadium Gold, a gold pill menu, sport pills, a tab bar on phones and stadium-photo headers. Home opens on Today with a seven-day strip, the featured play on a stadium photo, the next four plays with their last ten games, and the best live game in a big score panel.
The player page has the new bar chart with a gold line you can drag, the Floodlight grade (how often the line was cleared in past games, A to F, never a chance), a rolling average, line sensitivity, the spread of results and a minutes chart. Games a player missed are shown and never counted.
The Lab, Prop Board (now with grades), Live, Match Centre, Predictions, Track record, Plans and the landing page share the same design. The model's chance is the same number on every page.
There is no age question or age line anywhere on the site any more.

Pull requests: [#274](https://github.com/eisensteinerez/floodlight/pull/274)

Before: [redesign-home-1440-before.png](docs/releases/v1.171/redesign-home-1440-before.png), [redesign-home-390-before.png](docs/releases/v1.171/redesign-home-390-before.png), [redesign-live-1440-before.png](docs/releases/v1.171/redesign-live-1440-before.png), [redesign-live-390-before.png](docs/releases/v1.171/redesign-live-390-before.png), [redesign-player-1440-before.png](docs/releases/v1.171/redesign-player-1440-before.png), [redesign-player-390-before.png](docs/releases/v1.171/redesign-player-390-before.png), [redesign-propboard-1440-before.png](docs/releases/v1.171/redesign-propboard-1440-before.png), [redesign-propboard-390-before.png](docs/releases/v1.171/redesign-propboard-390-before.png)

After: [redesign-home-1440-after.png](docs/releases/v1.171/redesign-home-1440-after.png), [redesign-home-390-after.png](docs/releases/v1.171/redesign-home-390-after.png), [redesign-live-1440-after.png](docs/releases/v1.171/redesign-live-1440-after.png), [redesign-live-390-after.png](docs/releases/v1.171/redesign-live-390-after.png), [redesign-player-1440-after.png](docs/releases/v1.171/redesign-player-1440-after.png), [redesign-player-390-after.png](docs/releases/v1.171/redesign-player-390-after.png), [redesign-propboard-1440-after.png](docs/releases/v1.171/redesign-propboard-1440-after.png), [redesign-propboard-390-after.png](docs/releases/v1.171/redesign-propboard-390-after.png)

## v1.170 · 14 December 2026

No change to the site. The standing instructions for building Floodlight are now short (CLAUDE.md), with the longer notes moved to docs/agent-notes.md.

Pull requests: [#273](https://github.com/eisensteinerez/floodlight/pull/273)

## v1.169 · 11 December 2026

Home reads like a sports page now: TODAY with the date and a short slate line under it ("4 games · 3 live"), each figure saying what it counts, and the gold day picker. The unexplained "best prediction" figure is gone.
Top plays leads with one featured play: the pick as the headline, then three labelled figures (last 10 games, Floodlight model, edge vs the market with its unit), one line on why it leads, "Open research" and a Save that keeps it on your watchlist.
The next four plays are ranked rows beside it, each with its last ten games as small teal and coral marks ("7/10 over 3.5"); point at, tap or arrow through them for each game. The rest of the slate follows as a compact list.
No letter grades or counting numbers on Home. When nothing is open, the last graded slate shows as rows with Hit or Miss in words.

Pull requests: [#272](https://github.com/eisensteinerez/floodlight/pull/272)

Before: [home-editorial-1024-before.png](docs/releases/v1.169/home-editorial-1024-before.png), [home-editorial-1440-before.png](docs/releases/v1.169/home-editorial-1440-before.png), [home-editorial-390-before.png](docs/releases/v1.169/home-editorial-390-before.png)

After: [home-editorial-1024-after.png](docs/releases/v1.169/home-editorial-1024-after.png), [home-editorial-1440-after.png](docs/releases/v1.169/home-editorial-1440-after.png), [home-editorial-390-after.png](docs/releases/v1.169/home-editorial-390-after.png)

## v1.168 · 11 December 2026

The Lab's main chart is calmer and easier to read: slim flat bars, the line as a thin gold rule labelled "Line 26.5" at the edge, light gridlines and a few real dates instead of a label under every bar.
Hits are teal and misses coral for the side you chose, so with the Under the games below the line are the hits; a game on the line is a push and counts as neither. Numbers are no longer printed above every bar.
Point at, tap or arrow through the games to see one at a time: its date, opponent, result, minutes, value and where it landed against the line.
The Lab's other charts use the same gold line and colours, and the player card loses its glow and gold badges.

Pull requests: [#271](https://github.com/eisensteinerez/floodlight/pull/271)

Before: [lab-chart-1440-before.png](docs/releases/v1.168/lab-chart-1440-before.png), [lab-chart-390-before.png](docs/releases/v1.168/lab-chart-390-before.png)

After: [lab-chart-1440-after.png](docs/releases/v1.168/lab-chart-1440-after.png), [lab-chart-390-after.png](docs/releases/v1.168/lab-chart-390-after.png)

## v1.167 · 11 December 2026

In the Lab's Game log, the W and L letters use the shared text colours for wins and losses, so they stay readable on the dark background.

Pull requests: [#270](https://github.com/eisensteinerez/floodlight/pull/270)

## v1.166 · 11 December 2026

Floodlight has a calmer, editorial look: a near-black page, flat panels with 10 px corners and thin borders, cream text, and gold only for what is chosen. Section titles use the interface face at 20 px.
Numbers no longer count up, and sections and charts no longer slide or grow in. Every figure lines up in tabular numerals.
Charts share one set of outcome colours and one tooltip. Hovering anywhere in a game's column shows that game, and a tap keeps it open.

Pull requests: [#269](https://github.com/eisensteinerez/floodlight/pull/269)

Before: [editorial-home-1440-before.png](docs/releases/v1.166/editorial-home-1440-before.png), [editorial-propboard-390-before.png](docs/releases/v1.166/editorial-propboard-390-before.png)

After: [editorial-charts-1440-after.png](docs/releases/v1.166/editorial-charts-1440-after.png), [editorial-charts-390-after.png](docs/releases/v1.166/editorial-charts-390-after.png), [editorial-home-1440-after.png](docs/releases/v1.166/editorial-home-1440-after.png), [editorial-propboard-390-after.png](docs/releases/v1.166/editorial-propboard-390-after.png)

## v1.165 · 11 December 2026

The Lab's Every prop table is now Prop overview: plain numbers, the active window as a count like 8/10, sortable headers, and each line marked as a book's line, an estimate or your own.
The Game log has a toolbar for the time range and columns, shows shooting as made/attempted, keeps the date and opponent in view as it scrolls, and on a phone opens a row for the rest.
Picking a row in either table moves the chart above it.

Pull requests: [#268](https://github.com/eisensteinerez/floodlight/pull/268)

After: [lab-core-11-gl-1024.png](docs/releases/v1.165/lab-core-11-gl-1024.png), [lab-core-11-gl-1440.png](docs/releases/v1.165/lab-core-11-gl-1440.png), [lab-core-11-gl-390.png](docs/releases/v1.165/lab-core-11-gl-390.png), [lab-core-11-po-1024.png](docs/releases/v1.165/lab-core-11-po-1024.png), [lab-core-11-po-1440.png](docs/releases/v1.165/lab-core-11-po-1440.png), [lab-core-11-po-390.png](docs/releases/v1.165/lab-core-11-po-390.png)

## v1.164 · 11 December 2026

Lab Splits is one comparison section: a compact toolbar (Season, Venue, Opponent, More filters), removable filter chips and Reset.
Situations are dot plots on one 0–100% scale with the whole sample as a reference line; gold marks only the selected row.
Opponents are a sortable table with tonight’s opponent first and View all. Seasons are never mixed silently.

Pull requests: [#267](https://github.com/eisensteinerez/floodlight/pull/267)

After: [lab-splits-1024.png](docs/releases/v1.164/lab-splits-1024.png), [lab-splits-1440.png](docs/releases/v1.164/lab-splits-1440.png), [lab-splits-390.png](docs/releases/v1.164/lab-splits-390.png)

## v1.163 · 10 December 2026

On an NFL or college football game page, the Prediction card now draws Floodlight's chance for the pick beside the
market's on one scale, with the gap in points, instead of saying the two numbers in a sentence.
Where the chance Floodlight publishes is the market's own, the bars show the Floodlight model against the market, and
a line under them says so.

Pull requests: [#266](https://github.com/eisensteinerez/floodlight/pull/266)

Before: [game-pred-1440-before.png](docs/releases/v1.163/game-pred-1440-before.png), [game-pred-390-before.png](docs/releases/v1.163/game-pred-390-before.png), [game-pred-market-led-390-before.png](docs/releases/v1.163/game-pred-market-led-390-before.png)

After: [game-pred-1440-after.png](docs/releases/v1.163/game-pred-1440-after.png), [game-pred-390-after.png](docs/releases/v1.163/game-pred-390-after.png), [game-pred-final-390-after.png](docs/releases/v1.163/game-pred-final-390-after.png), [game-pred-market-led-390-after.png](docs/releases/v1.163/game-pred-market-led-390-after.png), [game-pred-no-market-390-after.png](docs/releases/v1.163/game-pred-no-market-390-after.png)

## v1.162 · 10 December 2026

The Lab Overview now leads with the top edge of the night: the player, the Edge in gold, and our chance against the market as two bars.
Rows are numbered, every figure lines up in columns, and the big numbers count up once when the page arrives.
While the Lab loads, the placeholder has the shape of the cards it becomes.

Pull requests: [#262](https://github.com/eisensteinerez/floodlight/pull/262)

After: [lab-core-10-hub-1440.png](docs/releases/v1.162/lab-core-10-hub-1440.png), [lab-core-10-hub-390.png](docs/releases/v1.162/lab-core-10-hub-390.png)

## v1.161 · 10 December 2026

Trend Finder rows read like a stat line: the hit rate is the one big number, every figure lines up in columns, and the
top-ranked trend carries the page's single gold mark. Rows lift slightly on hover, and the edge chip no longer runs into the hit rate.

Pull requests: [#259](https://github.com/eisensteinerez/floodlight/pull/259)

After: [lab-trends-premium-rows-1440-after.png](docs/releases/v1.161/lab-trends-premium-rows-1440-after.png), [lab-trends-premium-rows-390-after.png](docs/releases/v1.161/lab-trends-premium-rows-390-after.png)

## v1.160 · 10 December 2026

Predictions: the Edge on each Edge board card is now the same Edge as everywhere else, Floodlight's chance minus the market's. The supported edge still ranks the board and is named in the evidence.
Track record: "Old rules v new" shows which graded props each set of recommendation rules would have kept over 30 days, with the held-out test beside it.
On a phone, the record strip on Predictions is one line per kind with full labels and aligned figures, and the day switch stays on one row.

Pull requests: [#254](https://github.com/eisensteinerez/floodlight/pull/254)

## v1.159 · 10 December 2026

Player profile hero: a team-colour strip down the left edge (through the no-purple rule), and the headline stat tiles read like a trading card, left-aligned with an uppercase label, a big tabular figure and the rank under it.

Pull requests: [#260](https://github.com/eisensteinerez/floodlight/pull/260)

Before: [bz-player-hero-1440-before.png](docs/releases/v1.159/bz-player-hero-1440-before.png)

After: [bz-player-hero-1440-after.png](docs/releases/v1.159/bz-player-hero-1440-after.png), [bz-player-hero-390-after.png](docs/releases/v1.159/bz-player-hero-390-after.png)

## v1.158 · 10 December 2026

A new page, the model report card (/model-report.html), shows how Floodlight's chances held up on games the models had
not seen: a chart for each prop type of what we said against what happened, match forecasts against the market, and
the last 30 days of graded props. Every number comes from our test reports, and small samples are marked. It is not
linked from the menus yet.

Pull requests: [#265](https://github.com/eisensteinerez/floodlight/pull/265)

After: [model-report-after-390.png](docs/releases/v1.158/model-report-after-390.png), [model-report-after-desktop.png](docs/releases/v1.158/model-report-after-desktop.png)

## v1.157 · 10 December 2026

The three-dots menu is now in labelled groups (Account, Your pages, Preferences, Help, About) with a hairline between them, and it scrolls inside the window on short screens.
Create account has its icon back, Members shows only for staff, and What's new and Trust and data have their own icons instead of a sparkle and a clock.

Pull requests: [#261](https://github.com/eisensteinerez/floodlight/pull/261)

After: [menu-1440-after.png](docs/releases/v1.157/menu-1440-after.png), [menu-390-after.png](docs/releases/v1.157/menu-390-after.png)

## v1.156 · 10 December 2026

The version line in the footer of every page now spells the name "Floodlight", the same as the logo above it.
Before, it read "FloodLight".

Settings on a wide screen now has its sections in a list on the left (Appearance, Alerts, Home, Data, Accessibility,
About, Advanced), each with an icon and a line saying what is inside, and the open section beside it. A new About
section shows the version that is live and links to your profile, Trust and data, the guide and help. Phones keep
the row of pills.

Pull requests: [#263](https://github.com/eisensteinerez/floodlight/pull/263), [#264](https://github.com/eisensteinerez/floodlight/pull/264)

Before: [footer-name-1440-before.png](docs/releases/v1.156/footer-name-1440-before.png), [footer-name-390-before.png](docs/releases/v1.156/footer-name-390-before.png), [settings-sections-1440-before.png](docs/releases/v1.156/settings-sections-1440-before.png), [settings-sections-390-before.png](docs/releases/v1.156/settings-sections-390-before.png)

After: [footer-name-1440-after.png](docs/releases/v1.156/footer-name-1440-after.png), [footer-name-390-after.png](docs/releases/v1.156/footer-name-390-after.png), [settings-about-1440-after.png](docs/releases/v1.156/settings-about-1440-after.png), [settings-about-390-after.png](docs/releases/v1.156/settings-about-390-after.png), [settings-sections-1440-after.png](docs/releases/v1.156/settings-sections-1440-after.png), [settings-sections-390-after.png](docs/releases/v1.156/settings-sections-390-after.png)

## v1.155 · 10 December 2026

Lab Tools round 9. The Slip shows each leg's mini chart, the slip's model chance next to the market's (leg by leg and
multiplied), and a correlation warning when two legs come from the same game. The Watchlist shows how each line moved
since you added it and a sortable "Edge now", with a one-line how-to when empty. In Compare one L5/L10/L20 switch sits
with the charts and drives every player's chart. Every Lab term (Edge, Hit rate, Market chance, Model chance, Units) now
explains itself with a link to its Glossary entry.
On the slip, each leg now has a track on one 0-100% scale: the fill is the model's chance and the gold tick is the
market's, so the gap is the edge at a glance. Numbers use tabular figures.

Pull requests: [#242](https://github.com/eisensteinerez/floodlight/pull/242)

After: [lab-tools-9-compare-1440-after.png](docs/releases/v1.155/lab-tools-9-compare-1440-after.png), [lab-tools-9-slip-1440-after.png](docs/releases/v1.155/lab-tools-9-slip-1440-after.png), [lab-tools-9-slip-track-1440-after.png](docs/releases/v1.155/lab-tools-9-slip-track-1440-after.png), [lab-tools-9-slip-track-390-after.png](docs/releases/v1.155/lab-tools-9-slip-track-390-after.png), [lab-tools-9-tip-glossary-after.png](docs/releases/v1.155/lab-tools-9-tip-glossary-after.png), [lab-tools-9-watch-400-after.png](docs/releases/v1.155/lab-tools-9-watch-400-after.png)

## v1.154 · 10 December 2026

Trend Finder and Streaks rows show all 10 games in their chart again. The chart's bigger 13 px numbers had made it drop a
game at 300 px, so the chart column is now 320 px wide.

Pull requests: [#258](https://github.com/eisensteinerez/floodlight/pull/258)

## v1.153 · 10 December 2026

The Lab Overview is now a hub: top edges tonight across sports, the biggest streaks, and quick links to the Prop Board, Trends and the tools, each with a mini chart.
On the Prop Board the filter bar and the header row stay in view while you scroll, the Last 10 chart is wider and misses are clearly red.
With the detail drawer open, the up and down arrows move between lines; saved views sit in a chip row under the filters.
The board's last-10 measure is now called Hit rate vs market, so Edge means one thing across the site.

Pull requests: [#257](https://github.com/eisensteinerez/floodlight/pull/257)

After: [lab-core-9-board-390.png](docs/releases/v1.153/lab-core-9-board-390.png), [lab-core-9-board-pinned-1440.png](docs/releases/v1.153/lab-core-9-board-pinned-1440.png), [lab-core-9-drawer-1440.png](docs/releases/v1.153/lab-core-9-drawer-1440.png), [lab-core-9-hub-1440.png](docs/releases/v1.153/lab-core-9-hub-1440.png), [lab-core-9-hub-390.png](docs/releases/v1.153/lab-core-9-hub-390.png)

## v1.152 · 10 December 2026

Home top plays now fill their row (two wide cards, or a "More plays" card beside a single play), and each card shows one Edge: Floodlight chance minus the market. Hit rate vs market is in its tooltip.
Home chart labels and L5/L20 chips are 13 px, and the record's four figures share one size, with units below zero in the miss ink and ROI under them.
The Prop Board detail reads at 13 px or more, with a header over each part and Stadium Gold tiles.

Pull requests: [#256](https://github.com/eisensteinerez/floodlight/pull/256)

Before: [m22-home-five-plays-1440-before.png](docs/releases/v1.152/m22-home-five-plays-1440-before.png), [m22-home-record-1440-before.png](docs/releases/v1.152/m22-home-record-1440-before.png), [m22-home-two-plays-1440-before.png](docs/releases/v1.152/m22-home-two-plays-1440-before.png), [m22-propboard-drawer-1440-before.png](docs/releases/v1.152/m22-propboard-drawer-1440-before.png)

After: [m22-home-five-plays-1440-after.png](docs/releases/v1.152/m22-home-five-plays-1440-after.png), [m22-home-record-1440-after.png](docs/releases/v1.152/m22-home-record-1440-after.png), [m22-home-two-plays-1440-after.png](docs/releases/v1.152/m22-home-two-plays-1440-after.png), [m22-propboard-drawer-1440-after.png](docs/releases/v1.152/m22-propboard-drawer-1440-after.png)

## v1.151 · 10 December 2026

The Lab Core test file now passes in full on main.
On phones, the Lab tab strip shows its side fade again once the More button sits beside it.
Opening the Prop Board drawer right after landing no longer loses its focus to the page heading.

Pull requests: [#255](https://github.com/eisensteinerez/floodlight/pull/255)

## v1.150 · 10 December 2026

The Prop Board and Top plays no longer make an occasional visitor wait 4 to 6 seconds while the lines are checked:
a checked board is kept for the same 15 minutes the pages already allow, so the check made in the background is
always ready. Started games still drop off at once.

Pull requests: [#253](https://github.com/eisensteinerez/floodlight/pull/253)

## v1.149 · 10 December 2026

Every page now means the same thing by "Edge": Floodlight's chance minus the market's chance. The player's recent hit rate against the price is called "Hit rate vs market". The Track record can show the last 30 days of props under the old and new rules.

Pull requests: [#252](https://github.com/eisensteinerez/floodlight/pull/252)

## v1.148 · 10 December 2026

Tests only: the phone bottom-bar test now checks the labels are at least 12 px, since tabs moved to 13 px on Dec 9.

Pull requests: [#251](https://github.com/eisensteinerez/floodlight/pull/251)

## v1.147 · 10 December 2026

Every Lab Trends page now says when its numbers were read ("Updated 8:41 PM"), and Matchups shows when a team plays next
instead of "No game tonight" on every row. Trend Finder and Streaks rows use the shared bar chart with the gold line,
its value pill and the opponent and date under the bars, and their filters are the Prop Board's chips (prop, streak
length, hit rate over L5/L10/L20). A "How to read this" line opens each page, and the Lab's tabs on a phone never cut a word.

Pull requests: [#250](https://github.com/eisensteinerez/floodlight/pull/250)

Before: [lab-streaks-chips-1440-before.png](docs/releases/v1.147/lab-streaks-chips-1440-before.png), [lab-streaks-rows-1440-before.png](docs/releases/v1.147/lab-streaks-rows-1440-before.png), [lab-trends-chips-1440-before.png](docs/releases/v1.147/lab-trends-chips-1440-before.png), [lab-trends-rows-1440-before.png](docs/releases/v1.147/lab-trends-rows-1440-before.png), [lab-trends-tabs-390-before.png](docs/releases/v1.147/lab-trends-tabs-390-before.png)

After: [lab-streaks-chips-1440-after.png](docs/releases/v1.147/lab-streaks-chips-1440-after.png), [lab-streaks-rows-1440-after.png](docs/releases/v1.147/lab-streaks-rows-1440-after.png), [lab-trends-chips-1440-after.png](docs/releases/v1.147/lab-trends-chips-1440-after.png), [lab-trends-rows-1440-after.png](docs/releases/v1.147/lab-trends-rows-1440-after.png), [lab-trends-tabs-390-after.png](docs/releases/v1.147/lab-trends-tabs-390-after.png)

## v1.146 · 10 December 2026

Cards: the Lab hottest cards, the Prop Board frame, the empty state and the Games summary use the one Stadium Gold card; card titles use the section-title style.
Charts: opponent and date labels in brighter ink; a game of 0 is an 8 px miss block with a red 0; the line pill sits inside the right edge.
Home: with no top plays, the last graded slate shows as Hit and Miss cards, with See tomorrow.
The phone backdrop has no stripes.

Pull requests: [#248](https://github.com/eisensteinerez/floodlight/pull/248)

Before: [m21-home-1440-before.png](docs/releases/v1.146/m21-home-1440-before.png), [m21-home-390-before.png](docs/releases/v1.146/m21-home-390-before.png), [m21-lab-1440-before.png](docs/releases/v1.146/m21-lab-1440-before.png), [m21-match-1440-before.png](docs/releases/v1.146/m21-match-1440-before.png), [m21-predictions-1440-before.png](docs/releases/v1.146/m21-predictions-1440-before.png), [m21-settings-1440-before.png](docs/releases/v1.146/m21-settings-1440-before.png)

After: [m21-home-1440-after.png](docs/releases/v1.146/m21-home-1440-after.png), [m21-home-390-after.png](docs/releases/v1.146/m21-home-390-after.png), [m21-home-noplays-1440-after.png](docs/releases/v1.146/m21-home-noplays-1440-after.png), [m21-home-noplays-390-after.png](docs/releases/v1.146/m21-home-noplays-390-after.png), [m21-lab-1440-after.png](docs/releases/v1.146/m21-lab-1440-after.png), [m21-match-1440-after.png](docs/releases/v1.146/m21-match-1440-after.png), [m21-predictions-1440-after.png](docs/releases/v1.146/m21-predictions-1440-after.png), [m21-settings-1440-after.png](docs/releases/v1.146/m21-settings-1440-after.png)

## v1.145 · 10 December 2026

Top plays on Home is never an empty box: when today has no open line it shows the earliest later day's plays, named by their date, and otherwise how the last graded slate went ("Last night: 6–3") as hit and miss cards from the record.
All five play cards are the same card at the same size, three across then two.
A return visit draws the slate and the record it kept first, instead of grey bars, and the opening screen no longer shifts when styles load.

Pull requests: [#249](https://github.com/eisensteinerez/floodlight/pull/249)

Before: [home-plays-1440-before.png](docs/releases/v1.145/home-plays-1440-before.png), [home-plays-390-before.png](docs/releases/v1.145/home-plays-390-before.png)

After: [home-last-slate-1440-after.png](docs/releases/v1.145/home-last-slate-1440-after.png), [home-last-slate-390-after.png](docs/releases/v1.145/home-last-slate-390-after.png), [home-plays-1440-after.png](docs/releases/v1.145/home-plays-1440-after.png), [home-plays-390-after.png](docs/releases/v1.145/home-plays-390-after.png), [home-tomorrow-1440-after.png](docs/releases/v1.145/home-tomorrow-1440-after.png)

## v1.144 · 10 December 2026

Home opens faster after a deploy and in the evening. The scoreboard no longer waits for the boxing calendar, and the
boxing nights, league moves, tennis rankings and Top plays boards are kept through a server restart and read again
right after it starts, so the first visitor gets them at once with their own time.

Pull requests: [#247](https://github.com/eisensteinerez/floodlight/pull/247)

## v1.143 · 10 December 2026

No more "New version ready" pop-up. It used to show on normal loads, and after a Render restart that
changed nothing. When a different build really goes live, an open page now moves to it by itself on your next
change of page, or straight away in a background tab, and never while you are typing.

Pull requests: [#246](https://github.com/eisensteinerez/floodlight/pull/246)

## v1.142 · 10 December 2026

Matchups and Splits now load today's research straight away instead of falling back to a saved copy, and Matchups links
every team playing tonight to its props. Sports with no lines today are left out of the sport pills instead of showing 0.
Splits leave out splits with too few games (with a count) and use the same green and red as the bars. The Matchups
table is coloured for overs or unders, and its sort is named and marked.

Pull requests: [#217](https://github.com/eisensteinerez/floodlight/pull/217)

After: [lab-matchups-stadium-gold-1440-after.png](docs/releases/v1.142/lab-matchups-stadium-gold-1440-after.png), [lab-matchups-stadium-gold-390-after.png](docs/releases/v1.142/lab-matchups-stadium-gold-390-after.png), [lab-splits-stadium-gold-1440-after.png](docs/releases/v1.142/lab-splits-stadium-gold-1440-after.png), [lab-trends-no-lines-after.png](docs/releases/v1.142/lab-trends-no-lines-after.png)

## v1.141 · 10 December 2026

Track record: a "Player props by market" table shows each market and line (for example NHL shots on goal 0.5): hit rate, against the market's chance, units and ROI, with "Small sample" under 30 graded picks. "Positive edge only" now uses the recommended mark the record keeps from today.

Pull requests: [#231](https://github.com/eisensteinerez/floodlight/pull/231)

## v1.140 · 10 December 2026

The Prop Board is calmer: seven columns by default in tighter rows, the rest in a Columns picker that saved views remember. The Last 10 chart is the compact one with just the gold line pill.
A sport with no lines now says "No lines posted yet, check back closer to game time" instead of a blank table. The player drawer opens below the filters with an "Open full player page" link, and chip counts always match the rows they show.
The Lab home has a short "How to use the Lab" strip (filter, find the edge, add to slip) that you can hide for good.

Pull requests: [#245](https://github.com/eisensteinerez/floodlight/pull/245)

Before: [lab-core-8-drawer-1280-before.png](docs/releases/v1.140/lab-core-8-drawer-1280-before.png), [lab-core-8-empty-sport-1440-before.png](docs/releases/v1.140/lab-core-8-empty-sport-1440-before.png), [lab-core-8-lab-home-1440-before.png](docs/releases/v1.140/lab-core-8-lab-home-1440-before.png), [lab-core-8-lab-home-390-before.png](docs/releases/v1.140/lab-core-8-lab-home-390-before.png), [lab-core-8-prop-board-1440-before.png](docs/releases/v1.140/lab-core-8-prop-board-1440-before.png), [lab-core-8-prop-board-390-before.png](docs/releases/v1.140/lab-core-8-prop-board-390-before.png)

After: [lab-core-8-columns-1440-after.png](docs/releases/v1.140/lab-core-8-columns-1440-after.png), [lab-core-8-drawer-1280-after.png](docs/releases/v1.140/lab-core-8-drawer-1280-after.png), [lab-core-8-empty-sport-1440-after.png](docs/releases/v1.140/lab-core-8-empty-sport-1440-after.png), [lab-core-8-lab-home-1440-after.png](docs/releases/v1.140/lab-core-8-lab-home-1440-after.png), [lab-core-8-lab-home-390-after.png](docs/releases/v1.140/lab-core-8-lab-home-390-after.png), [lab-core-8-prop-board-1440-after.png](docs/releases/v1.140/lab-core-8-prop-board-1440-after.png), [lab-core-8-prop-board-390-after.png](docs/releases/v1.140/lab-core-8-prop-board-390-after.png)

## v1.139 · 10 December 2026

The opening screen now names the page (Home, the Lab, Predictions) with its title and description straight away, instead of grey bars while the scripts load.
On a phone, the Prop Board's Filters row stays at the top while the cards scroll.
Long page titles no longer run off 360 and 375px screens.

Pull requests: [#244](https://github.com/eisensteinerez/floodlight/pull/244)

After: [mobile-first-paint-390-after.png](docs/releases/v1.139/mobile-first-paint-390-after.png)

## v1.138 · 9 December 2026

Home opens faster on a phone: the day's title is in the first paint, the page no longer redraws itself whole each time a score or line arrives, and nothing below jumps while Top plays and the figures row load.
The pulsing live dot no longer keeps the browser busy on every screen that shows it.
On phones the sport row fades clearly at the edge where there is more to scroll to, and the figures row under the date is one line that scrolls.
Home's five Top plays use the one shared card.

Pull requests: [#243](https://github.com/eisensteinerez/floodlight/pull/243)

Before: [home-speed-1440-before.png](docs/releases/v1.138/home-speed-1440-before.png), [home-speed-390-before.png](docs/releases/v1.138/home-speed-390-before.png)

After: [home-speed-1440-after.png](docs/releases/v1.138/home-speed-1440-after.png), [home-speed-390-after.png](docs/releases/v1.138/home-speed-390-after.png)

## v1.137 · 9 December 2026

Match page polish on Stadium Gold (msg-21). The scoreboard's crests are full size again, and under it sits a labelled
market-chance bar: Kalshi's price for each result, gold for the home side, grey for the away side, each with its number
(no price, no bar). Upcoming matches get "Key player props": the open lines for the two sides from the same feed Home
and the Lab read, one per player, each on the shared bar chart against the line with its last-10 hit rate and count;
a line needs five games behind it, and with no open lines the section is not shown. Lineups ring the home side gold and
the away side neutral grey; green and red stay for hit and miss only. The Transfers page says "Transfers didn't load"
instead of printing the upstream error. Soccer and match pages never request the transfers feed.

Pull requests: [#240](https://github.com/eisensteinerez/floodlight/pull/240)

Before: [msg21-m-pl1-lineups-1280-before.png](docs/releases/v1.137/msg21-m-pl1-lineups-1280-before.png), [msg21-m-pl1-lineups-390-before.png](docs/releases/v1.137/msg21-m-pl1-lineups-390-before.png), [msg21-m-pl2-overview-1280-before.png](docs/releases/v1.137/msg21-m-pl2-overview-1280-before.png), [msg21-m-pl2-overview-390-before.png](docs/releases/v1.137/msg21-m-pl2-overview-390-before.png)

After: [match-lineups-gold-1280-after.png](docs/releases/v1.137/match-lineups-gold-1280-after.png), [match-lineups-gold-390-after.png](docs/releases/v1.137/match-lineups-gold-390-after.png), [match-pre-1280-after.png](docs/releases/v1.137/match-pre-1280-after.png), [match-pre-390-after.png](docs/releases/v1.137/match-pre-390-after.png)

## v1.136 · 9 December 2026

Games board: on a priced soccer or NBA game where the chance shown is the market's own, the row puts Market first and gives the Floodlight model its own bar, as match pages do. The drawer and Next up say the same.
Track record: a "Positive edge only" switch shows just the props published with a positive supported edge, apart from the record, which still counts every graded prop.
Track record: a calibration chart by sport and market (game picks and props apart), with the count on every range.

Pull requests: [#227](https://github.com/eisensteinerez/floodlight/pull/227)

## v1.135 · 9 December 2026

Home and the Lab answer faster: the league moves lists and the checked Lab boards are shown at once from the last reading and updated behind it.

Pull requests: [#241](https://github.com/eisensteinerez/floodlight/pull/241)

## v1.134 · 9 December 2026

Each prop market (sport, stat and line, e.g. NHL shots on goal 0.5) now has its own graded record with hit rate, units and sample size, flagged "small sample" under 30 picks. A prop whose edge is below its market's minimum, set from how far our chances ran above results, still shows in the Lab but is no longer a Top play or a recommended pick. Players back from a two-week absence get less confidence.

Pull requests: [#238](https://github.com/eisensteinerez/floodlight/pull/238)

## v1.133 · 9 December 2026

Pages wait less for their data: fight nights and tennis rankings answer at once from what was read, the Lab board is worked out once for everyone instead of for each request, and your parlays and invites no longer queue. A new check stops CSS font sizes under 11 px.

Pull requests: [#239](https://github.com/eisensteinerez/floodlight/pull/239)

## v1.132 · 9 December 2026

Home top plays: all five cards share one layout and a 140 px chart; a chart too narrow for its 12 px numbers shows fewer games; the line pill has a 10 px gutter; a game of 0 is a red stub when it misses.
Prop Board: the Last 10 chart keeps its pill and drops the per-bar numbers, with more space between columns.
Predictions: the Floodlight v market bars use the chart gold at full strength and a brighter neutral grey.

Pull requests: [#237](https://github.com/eisensteinerez/floodlight/pull/237)

Before: [m20-board-1440-before.png](docs/releases/v1.132/m20-board-1440-before.png), [m20-home-1440-before.png](docs/releases/v1.132/m20-home-1440-before.png)

After: [m20-board-1440-after.png](docs/releases/v1.132/m20-board-1440-after.png), [m20-games-vs-market-after.png](docs/releases/v1.132/m20-games-vs-market-after.png), [m20-home-1440-after.png](docs/releases/v1.132/m20-home-1440-after.png)

## v1.131 · 9 December 2026

Text: nothing on the site is under 12 px and tabs are 13 px; team crests are 24 px so their initials stay readable.
Titles: one page title (the gold TODAY, one size on every page) and one section title style everywhere.
Stadium Gold: possession is gold against grey, team colours are a short thin tick on a card edge, and W/D/L form uses one shared look.
Settings: Appearance is one tidy column with a preview as wide as the card.
- Sweep: a chosen Lab filter chip now wears the same gold as every other chosen filter, and soccer league chips use 14 px instead of 13.5 px.

Pull requests: [#229](https://github.com/eisensteinerez/floodlight/pull/229)

Before: [m18-settings-1440-before.png](docs/releases/v1.131/m18-settings-1440-before.png), [m18-soccer-1440-before.png](docs/releases/v1.131/m18-soccer-1440-before.png)

After: [m18-hd-home-1440-after.png](docs/releases/v1.131/m18-hd-home-1440-after.png), [m18-hd-home-400-after.png](docs/releases/v1.131/m18-hd-home-400-after.png), [m18-hd-lab-1440-after.png](docs/releases/v1.131/m18-hd-lab-1440-after.png), [m18-hd-lab-400-after.png](docs/releases/v1.131/m18-hd-lab-400-after.png), [m18-hd-predictions-1440-after.png](docs/releases/v1.131/m18-hd-predictions-1440-after.png), [m18-hd-predictions-400-after.png](docs/releases/v1.131/m18-hd-predictions-400-after.png), [m18-match-stats-1440-after.png](docs/releases/v1.131/m18-match-stats-1440-after.png), [m18-settings-1440-after.png](docs/releases/v1.131/m18-settings-1440-after.png), [m18-settings-400-after.png](docs/releases/v1.131/m18-settings-400-after.png), [m18-soccer-1440-after.png](docs/releases/v1.131/m18-soccer-1440-after.png), [m18-sweep-lab-chips.png](docs/releases/v1.131/m18-sweep-lab-chips.png), [m18-sweep-soccer-chips.png](docs/releases/v1.131/m18-sweep-soccer-chips.png)

## v1.130 · 9 December 2026

On a phone, a Prop Board line opens as a bottom sheet with the chart first; swipe down to close it.
The research panel no longer scrolls sideways, and the Watchlist fits a 360px screen.
All 48 phone screens re-checked at 390, 375 and 360px with fixture data.

Pull requests: [#233](https://github.com/eisensteinerez/floodlight/pull/233)

Before: [mobile-home-1440-before.png](docs/releases/v1.130/mobile-home-1440-before.png), [mobile-sheet-390-before.png](docs/releases/v1.130/mobile-sheet-390-before.png)

After: [mobile-home-1440-after.png](docs/releases/v1.130/mobile-home-1440-after.png), [mobile-research-panel-360-after.png](docs/releases/v1.130/mobile-research-panel-360-after.png), [mobile-sheet-360-after.png](docs/releases/v1.130/mobile-sheet-360-after.png), [mobile-sheet-390-after.png](docs/releases/v1.130/mobile-sheet-390-after.png), [mobile-watchlist-360-after.png](docs/releases/v1.130/mobile-watchlist-360-after.png)

## v1.129 · 9 December 2026

Predictions' Games tab opens at once: the forecasts no longer wait behind the player lines, and the last list shows while
a new one loads. When Transfermarkt blocks us, Home and Soccer show the last transfer list with its age instead of an
error on every page. Phones download a smaller stadium backdrop (87 KB instead of 244 KB).

Pull requests: [#236](https://github.com/eisensteinerez/floodlight/pull/236)

## v1.128 · 9 December 2026

Every bit of text is at least 12 px, including the game-flow graph labels on a phone (they were 6 px), the landing
table headings and the "Ctrl K" hint. A new check stops text under 12 px or any purple from coming back.

Pull requests: [#234](https://github.com/eisensteinerez/floodlight/pull/234)

## v1.127 · 9 December 2026

Soccer and the match page on Stadium Gold (live review of v1.110). When FotMob turns us away, a league we only get from it
no longer leaves a pill with nothing behind it, and a league pill's live count is a quiet dot with "1 live" in words, not a
filled red badge that read as an error. Comparisons are gold against neutral grey: the possession ring (the side with
more is gold), the chance split under cards and the scoreboard, momentum and the FotMob stats. A team's colour is only a
short tick at its edge of a card or the scoreboard, and a thin rule on its goals in Key moments. Form chips use the
theme's win, draw and loss tokens. The live strip holds six matches at most (extra live ones are counted, "+2 more
live"), with more room between them and a scroll that settles on a match. Match sections use the shared card, and the
overview's four stats and the FotMob stats tab use the shared comparison bars.

Pull requests: [#235](https://github.com/eisensteinerez/floodlight/pull/235)

Before: [msg18-soccer-hub-1440-before.png](docs/releases/v1.127/msg18-soccer-hub-1440-before.png), [msg18-soccer-hub-390-before.png](docs/releases/v1.127/msg18-soccer-hub-390-before.png), [msg18-soccer-match-live-1440-before.png](docs/releases/v1.127/msg18-soccer-match-live-1440-before.png), [msg18-soccer-match-live-390-before.png](docs/releases/v1.127/msg18-soccer-match-live-390-before.png), [msg18-soccer-match-live-y560-1440-before.png](docs/releases/v1.127/msg18-soccer-match-live-y560-1440-before.png)

After: [match-gold-1280-after.png](docs/releases/v1.127/match-gold-1280-after.png), [match-gold-390-after.png](docs/releases/v1.127/match-gold-390-after.png), [msg18-soccer-hub-1440-after.png](docs/releases/v1.127/msg18-soccer-hub-1440-after.png), [msg18-soccer-hub-390-after.png](docs/releases/v1.127/msg18-soccer-hub-390-after.png), [msg18-soccer-match-live-1440-after.png](docs/releases/v1.127/msg18-soccer-match-live-1440-after.png), [msg18-soccer-match-live-390-after.png](docs/releases/v1.127/msg18-soccer-match-live-390-after.png), [soccer-hub-1280-after.png](docs/releases/v1.127/soccer-hub-1280-after.png), [soccer-hub-390-after.png](docs/releases/v1.127/soccer-hub-390-after.png)

## v1.126 · 9 December 2026

The chart's "Show as a table" toggle is easier to tap on a touch screen. The rest is test upkeep: every browser suite
passes on main again.

Pull requests: [#232](https://github.com/eisensteinerez/floodlight/pull/232)

## v1.125 · 9 December 2026

NHL player props at a 0.5 line now rank only when the edge is 20 points or more, because our chance ran about 20 points high on them in the graded record. Players with few games on record get less confidence: full weight now needs 20 games.

Pull requests: [#230](https://github.com/eisensteinerez/floodlight/pull/230)

## v1.124 · 9 December 2026

On priced soccer games, and NBA games without ESPN's own number, the published and graded chance is now the market's, the same number the match pages lead with. The Floodlight model's own number stays on its own labelled line.

Pull requests: [#226](https://github.com/eisensteinerez/floodlight/pull/226)

## v1.123 · 9 December 2026

Share slip makes a clean card of your slip in Stadium Gold with the Floodlight mark: each leg's last 10 games against its line, L10 and season, and the combined L10. Share, download or copy it. No odds or payouts.
The Watchlist gives every watched player's next game (from tonight's board, or the team's schedule when no line is posted) and, for a starred line with none tonight, the last 10 against the line you starred.
Compare draws the players' last 10 games side by side on one shared line, the first player's by default and editable, or on each player's own line.
Stat labels across the Lab (L10, Edge, Hit rate, Streak, DvP and more) show the glossary's meaning on hover or focus.

Pull requests: [#228](https://github.com/eisensteinerez/floodlight/pull/228)

After: [lab-tools-8-card-after.png](docs/releases/v1.123/lab-tools-8-card-after.png), [lab-tools-8-compare-1440-after.png](docs/releases/v1.123/lab-tools-8-compare-1440-after.png), [lab-tools-8-tip-slip-after.png](docs/releases/v1.123/lab-tools-8-tip-slip-after.png), [lab-tools-8-watch-1440-after.png](docs/releases/v1.123/lab-tools-8-watch-1440-after.png)

## v1.122 · 9 December 2026

Charts: the prop line is a solid 2 px gold line and its value pill fits its number inside the chart.
Opponent and date labels under the bars stay at 12 px in narrow cards (charts redraw at the width they show at); crowded axes keep every other label, then just the opponent.
Home top plays: all five are the same card; plays four and five are its compact size, with the same padding, figures and labelled chart.

Pull requests: [#218](https://github.com/eisensteinerez/floodlight/pull/218)

Before: [m18-devito-1440-before.png](docs/releases/v1.122/m18-devito-1440-before.png), [m18-devito-400-before.png](docs/releases/v1.122/m18-devito-400-before.png), [m18-home-1440-before.png](docs/releases/v1.122/m18-home-1440-before.png), [m18-home-400-before.png](docs/releases/v1.122/m18-home-400-before.png), [m18-units-game-1440-before.png](docs/releases/v1.122/m18-units-game-1440-before.png), [m18-units-game-390-before.png](docs/releases/v1.122/m18-units-game-390-before.png), [m18-units-prop-1440-before.png](docs/releases/v1.122/m18-units-prop-1440-before.png), [m18-units-prop-390-before.png](docs/releases/v1.122/m18-units-prop-390-before.png)

After: [m18-devito-1440-after.png](docs/releases/v1.122/m18-devito-1440-after.png), [m18-devito-400-after.png](docs/releases/v1.122/m18-devito-400-after.png), [m18-home-1440-after.png](docs/releases/v1.122/m18-home-1440-after.png), [m18-home-400-after.png](docs/releases/v1.122/m18-home-400-after.png), [m18-home5-1024-after.png](docs/releases/v1.122/m18-home5-1024-after.png), [m18-home5-1440-after.png](docs/releases/v1.122/m18-home5-1440-after.png), [m18-home5-400-after.png](docs/releases/v1.122/m18-home5-400-after.png), [m18-units-game-1440-after.png](docs/releases/v1.122/m18-units-game-1440-after.png), [m18-units-game-390-after.png](docs/releases/v1.122/m18-units-game-390-after.png), [m18-units-prop-1440-after.png](docs/releases/v1.122/m18-units-prop-1440-after.png), [m18-units-prop-390-after.png](docs/releases/v1.122/m18-units-prop-390-after.png)

## v1.121 · 9 December 2026

More Sleeper prop lines now reach the board and the Lab: NBA points + rebounds, points + assists and rebounds + assists, NFL anytime touchdowns, passing + rushing yards and field goals were being skipped because Sleeper names them differently.
New: /api/stats/props gives each prop type's graded record (picks, hit rate, units, the market's chance, over and under apart) so pages can show how a prop type has done.

Pull requests: [#224](https://github.com/eisensteinerez/floodlight/pull/224)

## v1.120 · 9 December 2026

The Lab and Home now count open lines one way, so the overview, the Prop Board and Home agree. The Prop Board keeps Sport, Prop and Sort in view and puts the other filters in a Filters popover with a count and Reset.
Each row shows a readable last-10 chart. A click opens a wider detail drawer with the chart, our projection and why it ranks there, all above the fold. Empty cells and "Streak 0" are gone.
The Lab overview opens with four big tiles (lines open, top edge, hottest streak, best matchup) that lead to their tabs, plus "Updated x min ago". Home's Top plays use the same Edge ranking as the Prop Board.

Pull requests: [#223](https://github.com/eisensteinerez/floodlight/pull/223)

Before: [lab-core-7-home-1440-before.png](docs/releases/v1.120/lab-core-7-home-1440-before.png), [lab-core-7-home-390-before.png](docs/releases/v1.120/lab-core-7-home-390-before.png), [lab-core-7-lab-home-1440-before.png](docs/releases/v1.120/lab-core-7-lab-home-1440-before.png), [lab-core-7-lab-home-390-before.png](docs/releases/v1.120/lab-core-7-lab-home-390-before.png), [lab-core-7-prop-board-1440-before.png](docs/releases/v1.120/lab-core-7-prop-board-1440-before.png), [lab-core-7-prop-board-390-before.png](docs/releases/v1.120/lab-core-7-prop-board-390-before.png)

After: [lab-core-7-drawer-1280-after.png](docs/releases/v1.120/lab-core-7-drawer-1280-after.png), [lab-core-7-filters-1440-after.png](docs/releases/v1.120/lab-core-7-filters-1440-after.png), [lab-core-7-filters-390-after.png](docs/releases/v1.120/lab-core-7-filters-390-after.png), [lab-core-7-home-1440-after.png](docs/releases/v1.120/lab-core-7-home-1440-after.png), [lab-core-7-home-390-after.png](docs/releases/v1.120/lab-core-7-home-390-after.png), [lab-core-7-lab-home-1440-after.png](docs/releases/v1.120/lab-core-7-lab-home-1440-after.png), [lab-core-7-lab-home-390-after.png](docs/releases/v1.120/lab-core-7-lab-home-390-after.png), [lab-core-7-prop-board-1440-after.png](docs/releases/v1.120/lab-core-7-prop-board-1440-after.png), [lab-core-7-prop-board-390-after.png](docs/releases/v1.120/lab-core-7-prop-board-390-after.png)

## v1.119 · 9 December 2026

The Games list now carries the Floodlight model's own chance for each match next to the published one, so the board can show both, labelled.

Pull requests: [#225](https://github.com/eisensteinerez/floodlight/pull/225)

## v1.118 · 9 December 2026

Predictions: the record strip sits under the page title instead of floating beside it. On a day with fewer than four games, the Games tab also shows tomorrow and the day after, each under its date, and a sport with no games has no pill. Edge and kickoff small print is 13 px.
Track record: the units line falls from a zero line with only a faint tint below it, the chosen kind is split by sport under the chart, and "Limited sample" is said once at the top.
On a priced soccer or NBA game, where the market's chance is the one shown, the card says "Market" for it and gives the Floodlight model its own line.

Pull requests: [#220](https://github.com/eisensteinerez/floodlight/pull/220)

## v1.117 · 9 December 2026

A prop's edge now counts only as far as the player's own last 10 games beat the market's price, so a play like Over 0.5 points with a +0.1 record edge no longer tops Home. Picks also carry a confidence score to sort by.
NHL goal props are no longer ranked: they lost money on our graded record (14 picks, −5.6 units). They still show on the boards, with the reason.

Pull requests: [#213](https://github.com/eisensteinerez/floodlight/pull/213)

## v1.116 · 9 December 2026

Phone fixes: the Lab's tabs end in a "More" button that lists every Lab page; the track record page no longer scrolls
sideways; the Predictions record card and the player page's line card fit the screen with long figures; Home's stats
row fades at the edge. The phone audit now checks every screen with data in it, not only empty.

Pull requests: [#222](https://github.com/eisensteinerez/floodlight/pull/222)

Before: [mobile-data-history-390-before.png](docs/releases/v1.116/mobile-data-history-390-before.png), [mobile-data-home-1440-before.png](docs/releases/v1.116/mobile-data-home-1440-before.png), [mobile-data-lab-390-before.png](docs/releases/v1.116/mobile-data-lab-390-before.png), [mobile-data-lab-props-390-before.png](docs/releases/v1.116/mobile-data-lab-props-390-before.png), [mobile-data-player-390-before.png](docs/releases/v1.116/mobile-data-player-390-before.png), [mobile-data-predictions-390-before.png](docs/releases/v1.116/mobile-data-predictions-390-before.png)

After: [mobile-data-account-390-after.png](docs/releases/v1.116/mobile-data-account-390-after.png), [mobile-data-account-sheet-390-after.png](docs/releases/v1.116/mobile-data-account-sheet-390-after.png), [mobile-data-alerts-390-after.png](docs/releases/v1.116/mobile-data-alerts-390-after.png), [mobile-data-baseball-390-after.png](docs/releases/v1.116/mobile-data-baseball-390-after.png), [mobile-data-basketball-390-after.png](docs/releases/v1.116/mobile-data-basketball-390-after.png), [mobile-data-boxing-390-after.png](docs/releases/v1.116/mobile-data-boxing-390-after.png), [mobile-data-college-basketball-390-after.png](docs/releases/v1.116/mobile-data-college-basketball-390-after.png), [mobile-data-college-football-390-after.png](docs/releases/v1.116/mobile-data-college-football-390-after.png), [mobile-data-football-390-after.png](docs/releases/v1.116/mobile-data-football-390-after.png), [mobile-data-groups-390-after.png](docs/releases/v1.116/mobile-data-groups-390-after.png), [mobile-data-guide-390-after.png](docs/releases/v1.116/mobile-data-guide-390-after.png), [mobile-data-help-390-after.png](docs/releases/v1.116/mobile-data-help-390-after.png), [mobile-data-history-390-after.png](docs/releases/v1.116/mobile-data-history-390-after.png), [mobile-data-history-430-after.png](docs/releases/v1.116/mobile-data-history-430-after.png), [mobile-data-hockey-390-after.png](docs/releases/v1.116/mobile-data-hockey-390-after.png), [mobile-data-home-1440-after.png](docs/releases/v1.116/mobile-data-home-1440-after.png), [mobile-data-home-390-after.png](docs/releases/v1.116/mobile-data-home-390-after.png), [mobile-data-home-430-after.png](docs/releases/v1.116/mobile-data-home-430-after.png), [mobile-data-inbox-390-after.png](docs/releases/v1.116/mobile-data-inbox-390-after.png), [mobile-data-lab-390-after.png](docs/releases/v1.116/mobile-data-lab-390-after.png), [mobile-data-lab-430-after.png](docs/releases/v1.116/mobile-data-lab-430-after.png), [mobile-data-lab-compare-390-after.png](docs/releases/v1.116/mobile-data-lab-compare-390-after.png), [mobile-data-lab-explorer-390-after.png](docs/releases/v1.116/mobile-data-lab-explorer-390-after.png), [mobile-data-lab-glossary-390-after.png](docs/releases/v1.116/mobile-data-lab-glossary-390-after.png), [mobile-data-lab-matchup-390-after.png](docs/releases/v1.116/mobile-data-lab-matchup-390-after.png), [mobile-data-lab-more-414-after.png](docs/releases/v1.116/mobile-data-lab-more-414-after.png), [mobile-data-lab-props-390-after.png](docs/releases/v1.116/mobile-data-lab-props-390-after.png), [mobile-data-lab-streaks-390-after.png](docs/releases/v1.116/mobile-data-lab-streaks-390-after.png), [mobile-data-lab-trends-390-after.png](docs/releases/v1.116/mobile-data-lab-trends-390-after.png), [mobile-data-lab-watchlist-390-after.png](docs/releases/v1.116/mobile-data-lab-watchlist-390-after.png), [mobile-data-landing-390-after.png](docs/releases/v1.116/mobile-data-landing-390-after.png), [mobile-data-live-390-after.png](docs/releases/v1.116/mobile-data-live-390-after.png), [mobile-data-match-centre-390-after.png](docs/releases/v1.116/mobile-data-match-centre-390-after.png), [mobile-data-notfound-390-after.png](docs/releases/v1.116/mobile-data-notfound-390-after.png), [mobile-data-parlays-390-after.png](docs/releases/v1.116/mobile-data-parlays-390-after.png), [mobile-data-player-375-after.png](docs/releases/v1.116/mobile-data-player-375-after.png), [mobile-data-player-390-after.png](docs/releases/v1.116/mobile-data-player-390-after.png), [mobile-data-player-nhl-390-after.png](docs/releases/v1.116/mobile-data-player-nhl-390-after.png), [mobile-data-predictions-390-after.png](docs/releases/v1.116/mobile-data-predictions-390-after.png), [mobile-data-predictions-430-after.png](docs/releases/v1.116/mobile-data-predictions-430-after.png), [mobile-data-pricing-390-after.png](docs/releases/v1.116/mobile-data-pricing-390-after.png), [mobile-data-privacy-390-after.png](docs/releases/v1.116/mobile-data-privacy-390-after.png), [mobile-data-profile-390-after.png](docs/releases/v1.116/mobile-data-profile-390-after.png), [mobile-data-recap-390-after.png](docs/releases/v1.116/mobile-data-recap-390-after.png), [mobile-data-record-390-after.png](docs/releases/v1.116/mobile-data-record-390-after.png), [mobile-data-research-panel-390-after.png](docs/releases/v1.116/mobile-data-research-panel-390-after.png), [mobile-data-search-390-after.png](docs/releases/v1.116/mobile-data-search-390-after.png), [mobile-data-settings-390-after.png](docs/releases/v1.116/mobile-data-settings-390-after.png), [mobile-data-soccer-390-after.png](docs/releases/v1.116/mobile-data-soccer-390-after.png), [mobile-data-status-390-after.png](docs/releases/v1.116/mobile-data-status-390-after.png), [mobile-data-tennis-390-after.png](docs/releases/v1.116/mobile-data-tennis-390-after.png), [mobile-data-terms-390-after.png](docs/releases/v1.116/mobile-data-terms-390-after.png), [mobile-data-today-390-after.png](docs/releases/v1.116/mobile-data-today-390-after.png), [mobile-data-transfers-390-after.png](docs/releases/v1.116/mobile-data-transfers-390-after.png), [mobile-data-ufc-390-after.png](docs/releases/v1.116/mobile-data-ufc-390-after.png)

## v1.115 · 9 December 2026

Top plays on Home now follow the Prop Board's Edge order, so a play with a +0.1 edge is no longer first; all five plays are the same card.
"Updating scores…" goes as soon as the first scoreboard answers, and the shared schedule reader gives up on a request after 12 seconds.
The sport pill row no longer jumps back to the start after the first swipe, and Home's figures row wraps on phones.

Pull requests: [#221](https://github.com/eisensteinerez/floodlight/pull/221)

After: [five-cards-1440-after.png](docs/releases/v1.115/five-cards-1440-after.png), [five-cards-390-after.png](docs/releases/v1.115/five-cards-390-after.png)

## v1.114 · 9 December 2026

Compare opens on an example from tonight's board: the two biggest edges on one stat, marked as an example, with a Clear button. Once cleared, it offers up to three one-tap pairs.
Empty Watchlist and Slip pages use the shared empty state, with one-click lines from tonight's board such as "Add Edwards O25.5 points" (each with its edge and L10 record).
The Slip has a summary card: combined L10 from each leg's real last 10 games, the weakest leg, and the all-legs record when the legs share games.
A three-step Lab tour (Prop Board, Trends, Slip) shows on a first visit and can be dismissed for good.

Pull requests: [#216](https://github.com/eisensteinerez/floodlight/pull/216)

After: [lab-tools-7-compare-after.png](docs/releases/v1.114/lab-tools-7-compare-after.png), [lab-tools-7-slip-after.png](docs/releases/v1.114/lab-tools-7-slip-after.png), [lab-tools-7-slipe-after.png](docs/releases/v1.114/lab-tools-7-slipe-after.png), [lab-tools-7-tour-after.png](docs/releases/v1.114/lab-tools-7-tour-after.png)

## v1.113 · 9 December 2026

PrizePicks refuses our server, so player lines come from Sleeper. The Lab and Predictions no longer warn that
PrizePicks "didn't answer" on every visit; Trust and data still shows the refusal.

Pull requests: [#219](https://github.com/eisensteinerez/floodlight/pull/219)

## v1.112 · 9 December 2026

An NFL player with no stats yet this season (a backup quarterback, say) opens on last season without an error behind
the scenes.

Pull requests: [#215](https://github.com/eisensteinerez/floodlight/pull/215)

## v1.111 · 9 December 2026

Lab Matchups, Trends and the splits module open on the last research read at once, even right after an update, while
a fresh read runs behind it, so "Today's update didn't load" no longer shows after a deploy. Lab boards answer faster:
the league schedule and injury report are no longer read again while a page waits.

Pull requests: [#214](https://github.com/eisensteinerez/floodlight/pull/214)

## v1.110 · 9 December 2026

The Prop Board now ranks lines by Edge: our last-10 hit rate, adjusted so a short hot streak isn't taken at face value, against the market's chance, shown in green or red with the games behind it. Hit rate is still one tap away. Each line's detail says why it ranks where it does, the board has a key for its bar charts with a link to How to read a chart, and the Lab overview's Trend of the day shows its last cards at once while it refreshes.

Pull requests: [#211](https://github.com/eisensteinerez/floodlight/pull/211)

Before: [lab-core-6-lab-home-1440-before.png](docs/releases/v1.110/lab-core-6-lab-home-1440-before.png), [lab-core-6-lab-home-390-before.png](docs/releases/v1.110/lab-core-6-lab-home-390-before.png), [lab-core-6-prop-board-1440-before.png](docs/releases/v1.110/lab-core-6-prop-board-1440-before.png), [lab-core-6-prop-board-390-before.png](docs/releases/v1.110/lab-core-6-prop-board-390-before.png), [lab-core-6-prop-board-rows-1440-before.png](docs/releases/v1.110/lab-core-6-prop-board-rows-1440-before.png), [lab-core-6-prop-board-rows-390-before.png](docs/releases/v1.110/lab-core-6-prop-board-rows-390-before.png)

After: [lab-core-6-lab-home-1440-after.png](docs/releases/v1.110/lab-core-6-lab-home-1440-after.png), [lab-core-6-lab-home-390-after.png](docs/releases/v1.110/lab-core-6-lab-home-390-after.png), [lab-core-6-prop-board-1440-after.png](docs/releases/v1.110/lab-core-6-prop-board-1440-after.png), [lab-core-6-prop-board-390-after.png](docs/releases/v1.110/lab-core-6-prop-board-390-after.png), [lab-core-6-prop-board-rows-1440-after.png](docs/releases/v1.110/lab-core-6-prop-board-rows-1440-after.png), [lab-core-6-prop-board-rows-390-after.png](docs/releases/v1.110/lab-core-6-prop-board-rows-390-after.png)

## v1.109 · 9 December 2026

A link to the Glossary that asks for "How to read a chart" (such as the Prop Board's chart key) now opens on that section.

Pull requests: [#212](https://github.com/eisensteinerez/floodlight/pull/212)

## v1.108 · 9 December 2026

On a priced soccer or NBA game, the chance we show is now the market's: in testing on past games, no mix of our model and the market beat the market alone. Our model's own number still shows on its own line.
The calibration data now comes per sport and market, ready for a calibration chart on Predictions.
docs/props-ranking-fields.md lists which prop numbers each page ranks by.

Pull requests: [#205](https://github.com/eisensteinerez/floodlight/pull/205)

## v1.107 · 9 December 2026

Phone fixes: the Lab's tab strip no longer cuts a tab at the edge (the fade and small arrows now follow where the strip
is scrolled), long Lab titles like "WATCHLIST" fit the screen, Prop Board cards show the whole player name, and the
Glossary's jump links are easier to press.

Pull requests: [#210](https://github.com/eisensteinerez/floodlight/pull/210)

Before: [mobile-v100-home-1440-before.png](docs/releases/v1.107/mobile-v100-home-1440-before.png), [mobile-v100-lab-glossary-390-before.png](docs/releases/v1.107/mobile-v100-lab-glossary-390-before.png), [mobile-v100-lab-props-390-before.png](docs/releases/v1.107/mobile-v100-lab-props-390-before.png), [mobile-v100-lab-watchlist-390-before.png](docs/releases/v1.107/mobile-v100-lab-watchlist-390-before.png)

After: [mobile-v100-account-390-after.png](docs/releases/v1.107/mobile-v100-account-390-after.png), [mobile-v100-account-sheet-390-after.png](docs/releases/v1.107/mobile-v100-account-sheet-390-after.png), [mobile-v100-alerts-390-after.png](docs/releases/v1.107/mobile-v100-alerts-390-after.png), [mobile-v100-baseball-390-after.png](docs/releases/v1.107/mobile-v100-baseball-390-after.png), [mobile-v100-basketball-390-after.png](docs/releases/v1.107/mobile-v100-basketball-390-after.png), [mobile-v100-boxing-390-after.png](docs/releases/v1.107/mobile-v100-boxing-390-after.png), [mobile-v100-college-basketball-390-after.png](docs/releases/v1.107/mobile-v100-college-basketball-390-after.png), [mobile-v100-college-football-390-after.png](docs/releases/v1.107/mobile-v100-college-football-390-after.png), [mobile-v100-football-390-after.png](docs/releases/v1.107/mobile-v100-football-390-after.png), [mobile-v100-groups-390-after.png](docs/releases/v1.107/mobile-v100-groups-390-after.png), [mobile-v100-guide-390-after.png](docs/releases/v1.107/mobile-v100-guide-390-after.png), [mobile-v100-help-390-after.png](docs/releases/v1.107/mobile-v100-help-390-after.png), [mobile-v100-history-390-after.png](docs/releases/v1.107/mobile-v100-history-390-after.png), [mobile-v100-hockey-390-after.png](docs/releases/v1.107/mobile-v100-hockey-390-after.png), [mobile-v100-home-1440-after.png](docs/releases/v1.107/mobile-v100-home-1440-after.png), [mobile-v100-home-390-after.png](docs/releases/v1.107/mobile-v100-home-390-after.png), [mobile-v100-inbox-390-after.png](docs/releases/v1.107/mobile-v100-inbox-390-after.png), [mobile-v100-lab-390-after.png](docs/releases/v1.107/mobile-v100-lab-390-after.png), [mobile-v100-lab-compare-390-after.png](docs/releases/v1.107/mobile-v100-lab-compare-390-after.png), [mobile-v100-lab-explorer-390-after.png](docs/releases/v1.107/mobile-v100-lab-explorer-390-after.png), [mobile-v100-lab-glossary-390-after.png](docs/releases/v1.107/mobile-v100-lab-glossary-390-after.png), [mobile-v100-lab-matchup-390-after.png](docs/releases/v1.107/mobile-v100-lab-matchup-390-after.png), [mobile-v100-lab-props-390-after.png](docs/releases/v1.107/mobile-v100-lab-props-390-after.png), [mobile-v100-lab-streaks-390-after.png](docs/releases/v1.107/mobile-v100-lab-streaks-390-after.png), [mobile-v100-lab-trends-390-after.png](docs/releases/v1.107/mobile-v100-lab-trends-390-after.png), [mobile-v100-lab-watchlist-390-after.png](docs/releases/v1.107/mobile-v100-lab-watchlist-390-after.png), [mobile-v100-landing-390-after.png](docs/releases/v1.107/mobile-v100-landing-390-after.png), [mobile-v100-live-390-after.png](docs/releases/v1.107/mobile-v100-live-390-after.png), [mobile-v100-match-centre-390-after.png](docs/releases/v1.107/mobile-v100-match-centre-390-after.png), [mobile-v100-notfound-390-after.png](docs/releases/v1.107/mobile-v100-notfound-390-after.png), [mobile-v100-parlays-390-after.png](docs/releases/v1.107/mobile-v100-parlays-390-after.png), [mobile-v100-player-390-after.png](docs/releases/v1.107/mobile-v100-player-390-after.png), [mobile-v100-player-nhl-390-after.png](docs/releases/v1.107/mobile-v100-player-nhl-390-after.png), [mobile-v100-predictions-390-after.png](docs/releases/v1.107/mobile-v100-predictions-390-after.png), [mobile-v100-pricing-390-after.png](docs/releases/v1.107/mobile-v100-pricing-390-after.png), [mobile-v100-privacy-390-after.png](docs/releases/v1.107/mobile-v100-privacy-390-after.png), [mobile-v100-profile-390-after.png](docs/releases/v1.107/mobile-v100-profile-390-after.png), [mobile-v100-recap-390-after.png](docs/releases/v1.107/mobile-v100-recap-390-after.png), [mobile-v100-record-390-after.png](docs/releases/v1.107/mobile-v100-record-390-after.png), [mobile-v100-research-panel-390-after.png](docs/releases/v1.107/mobile-v100-research-panel-390-after.png), [mobile-v100-search-390-after.png](docs/releases/v1.107/mobile-v100-search-390-after.png), [mobile-v100-settings-390-after.png](docs/releases/v1.107/mobile-v100-settings-390-after.png), [mobile-v100-soccer-390-after.png](docs/releases/v1.107/mobile-v100-soccer-390-after.png), [mobile-v100-status-390-after.png](docs/releases/v1.107/mobile-v100-status-390-after.png), [mobile-v100-tennis-390-after.png](docs/releases/v1.107/mobile-v100-tennis-390-after.png), [mobile-v100-terms-390-after.png](docs/releases/v1.107/mobile-v100-terms-390-after.png), [mobile-v100-today-390-after.png](docs/releases/v1.107/mobile-v100-today-390-after.png), [mobile-v100-transfers-390-after.png](docs/releases/v1.107/mobile-v100-transfers-390-after.png), [mobile-v100-ufc-390-after.png](docs/releases/v1.107/mobile-v100-ufc-390-after.png)

## v1.106 · 9 December 2026

Home's kept scores now update as each scoreboard answers, and a scoreboard request that never answers no longer blocks the refresh.
The "Scores as of…" banner shows only when scores are over 10 minutes old and the refresh failed, with a Retry button that asks again at once.
Top plays cards show the edge against the market beside the hit rate when a book prices both sides.

Pull requests: [#209](https://github.com/eisensteinerez/floodlight/pull/209)

Before: [edge-chip-1440-before.png](docs/releases/v1.106/edge-chip-1440-before.png), [edge-chip-390-before.png](docs/releases/v1.106/edge-chip-390-before.png)

After: [edge-chip-1440-after.png](docs/releases/v1.106/edge-chip-1440-after.png), [edge-chip-390-after.png](docs/releases/v1.106/edge-chip-390-after.png)

## v1.105 · 9 December 2026

The match Stats tab compares the two teams on horizontal bars, with the side that has more in gold. The H2H tab shows the last five meetings as result chips with a summary line.
On Soccer, every upcoming card we predict shows an "Our prediction" chip, and a "Best edges today" strip lists the matches where our model is furthest above the market price.

Pull requests: [#208](https://github.com/eisensteinerez/floodlight/pull/208)

Before: [match-h2h-1440-before.png](docs/releases/v1.105/match-h2h-1440-before.png), [match-h2h-390-before.png](docs/releases/v1.105/match-h2h-390-before.png), [match-stats-1440-before.png](docs/releases/v1.105/match-stats-1440-before.png), [match-stats-390-before.png](docs/releases/v1.105/match-stats-390-before.png), [soccer-hub-edges-1440-before.png](docs/releases/v1.105/soccer-hub-edges-1440-before.png), [soccer-hub-edges-390-before.png](docs/releases/v1.105/soccer-hub-edges-390-before.png)

After: [match-h2h-1440-after.png](docs/releases/v1.105/match-h2h-1440-after.png), [match-h2h-390-after.png](docs/releases/v1.105/match-h2h-390-after.png), [match-stats-1440-after.png](docs/releases/v1.105/match-stats-1440-after.png), [match-stats-390-after.png](docs/releases/v1.105/match-stats-390-after.png), [soccer-hub-edges-1440-after.png](docs/releases/v1.105/soccer-hub-edges-1440-after.png), [soccer-hub-edges-390-after.png](docs/releases/v1.105/soccer-hub-edges-390-after.png)

## v1.104 · 9 December 2026

Trend Finder now ranks by edge by default: the hit rate shrunk toward how often that stat usually clears, minus the
market's chance, with at most 2 rows per player. Every trend and streak row shows an Edge chip with its sample size,
and Streaks can sort by it. Matchups link each team playing tonight to the Prop Board, filtered to the players facing
it, and every Split card opens with one plain line such as "More goals at home: 0.9 vs 0.4 goals, n = 12/11".

Pull requests: [#207](https://github.com/eisensteinerez/floodlight/pull/207)

After: [lab-matchups-stadium-gold-1440-after.png](docs/releases/v1.104/lab-matchups-stadium-gold-1440-after.png), [lab-matchups-stadium-gold-390-after.png](docs/releases/v1.104/lab-matchups-stadium-gold-390-after.png), [lab-splits-takeaways-1440-after.png](docs/releases/v1.104/lab-splits-takeaways-1440-after.png), [lab-trends-stadium-gold-1440-after.png](docs/releases/v1.104/lab-trends-stadium-gold-1440-after.png), [lab-trends-stadium-gold-390-after.png](docs/releases/v1.104/lab-trends-stadium-gold-390-after.png)

## v1.103 · 9 December 2026

Compare has an "Edge vs market" row: the model's adjusted last-10 hit rate minus the market's chance, with the games it counts, and the best in gold.
Each Slip leg shows its edge beside its L10 hit rate, or says why there is none (another line or side, or no two-sided price). Same-game legs keep their note. No odds or payouts.
The Watchlist says whether each player is on tonight's board and how many lines are posted, with a link to their Prop Board row.

Pull requests: [#206](https://github.com/eisensteinerez/floodlight/pull/206)

After: [lab-tools-6-compare-after.png](docs/releases/v1.103/lab-tools-6-compare-after.png), [lab-tools-6-slip-after.png](docs/releases/v1.103/lab-tools-6-slip-after.png), [lab-tools-6-watchlist-after.png](docs/releases/v1.103/lab-tools-6-watchlist-after.png)

## v1.102 · 9 December 2026

The Trends rows, the Watchlist and the Slip now draw their small last-10 charts with the site's one compact chart: green hits, red misses, the gold line.

Pull requests: [#203](https://github.com/eisensteinerez/floodlight/pull/203)

## v1.101 · 9 December 2026

### Predictions: every pair bar at 12 px

- The Games board and drawer bars now match the shared thick bar (flKit.bar is-lg / flKit.versus, 12 px since PR 200).
  That covers Floodlight v market, and the drawer's team comparison bars (home in gold, away in neutral grey, rounded,
  with the value at the end).

Also: Predictions: board and drawer pair bars at 12 px.

Pull requests: [#201](https://github.com/eisensteinerez/floodlight/pull/201)

After: [pred-drawer-1440-after.png](docs/releases/v1.101/pred-drawer-1440-after.png), [pred-drawer-390-after.png](docs/releases/v1.101/pred-drawer-390-after.png), [pred-games-1440-after.png](docs/releases/v1.101/pred-games-1440-after.png), [pred-games-390-after.png](docs/releases/v1.101/pred-games-390-after.png), [pred-record-1440-after.png](docs/releases/v1.101/pred-record-1440-after.png), [pred-record-390-after.png](docs/releases/v1.101/pred-record-390-after.png), [pred-thin-1440-after.png](docs/releases/v1.101/pred-thin-1440-after.png), [pred-thin-390-after.png](docs/releases/v1.101/pred-thin-390-after.png), [record-1440-after.png](docs/releases/v1.101/record-1440-after.png), [record-390-after.png](docs/releases/v1.101/record-390-after.png), [record-wl-1440-after.png](docs/releases/v1.101/record-wl-1440-after.png), [record-wl-390-after.png](docs/releases/v1.101/record-wl-390-after.png)

## v1.100 · 9 December 2026

On the match page and the game cards, the Floodlight and Market bars now look like the shared horizontal bar: 12 px, rounded, gold for Floodlight, grey for the market, with the value at the end.
Row-size charts (under 48 px tall: compact charts and table cells) keep no labels at all, so the "0" is drawn only on full and card charts. Zero games still show as a grey stub at every size. This fixes the Prop Board row check in lc1.

Pull requests: [#204](https://github.com/eisensteinerez/floodlight/pull/204)

Before: [mbars-match-pred-1440-before.png](docs/releases/v1.100/mbars-match-pred-1440-before.png), [mbars-match-pred-400-before.png](docs/releases/v1.100/mbars-match-pred-400-before.png), [mbars-soccer-card-1440-before.png](docs/releases/v1.100/mbars-soccer-card-1440-before.png), [mbars-soccer-card-400-before.png](docs/releases/v1.100/mbars-soccer-card-400-before.png)

After: [mbars-match-pred-1440-after.png](docs/releases/v1.100/mbars-match-pred-1440-after.png), [mbars-match-pred-400-after.png](docs/releases/v1.100/mbars-match-pred-400-after.png), [mbars-soccer-card-1440-after.png](docs/releases/v1.100/mbars-soccer-card-1440-after.png), [mbars-soccer-card-400-after.png](docs/releases/v1.100/mbars-soccer-card-400-after.png)

## v1.99 · 9 December 2026

Home's "Top plays today" now loads through `flKit.cacheFirst`. Today's five plays are kept per reader and plan, so a return visit draws them at once with "Updated x min ago. Checking for newer lines…" while the fresh read loads.
The landing page's sample card draws its ten games with the shared chart (`flKit.bars`) instead of hand-drawn bars over a dashed line.

Pull requests: [#202](https://github.com/eisensteinerez/floodlight/pull/202)

Before: [landing-sample-1440-before.png](docs/releases/v1.99/landing-sample-1440-before.png), [landing-sample-400-before.png](docs/releases/v1.99/landing-sample-400-before.png)

After: [landing-sample-1440-after.png](docs/releases/v1.99/landing-sample-1440-after.png), [landing-sample-400-after.png](docs/releases/v1.99/landing-sample-400-after.png)

## v1.98 · 9 December 2026

Shared chart: every game of 0 is a grey 4 px rounded stub with a "0" over it, by default, at every size. `flKit.compact` is the one 140 x 40 chart for table rows and cards. Chart tooltips close when the pointer leaves, on scroll and on a tap outside.
New `flKit.cacheFirst`: shows the last good answer at once with "Updated x min ago" and refreshes it in the background, so Home and the Lab can stop waiting on a cold load.
Stadium Gold sweep: one card padding on every page. Game headers and match cards are dark with a thin team-colour edge instead of a colour wash. Nothing on Home, Soccer or Match is printed under 12 px. The Floodlight vs Market bar is 12 px.

Pull requests: [#200](https://github.com/eisensteinerez/floodlight/pull/200)

Before: [q-charts-1440-before.png](docs/releases/v1.98/q-charts-1440-before.png), [q-charts-400-before.png](docs/releases/v1.98/q-charts-400-before.png), [q-leadgame-1440-before.png](docs/releases/v1.98/q-leadgame-1440-before.png), [q-leadgame-400-before.png](docs/releases/v1.98/q-leadgame-400-before.png), [q-match-1440-before.png](docs/releases/v1.98/q-match-1440-before.png), [q-match-400-before.png](docs/releases/v1.98/q-match-400-before.png)

After: [q-charts-1440-after.png](docs/releases/v1.98/q-charts-1440-after.png), [q-charts-400-after.png](docs/releases/v1.98/q-charts-400-after.png), [q-leadgame-1440-after.png](docs/releases/v1.98/q-leadgame-1440-after.png), [q-leadgame-400-after.png](docs/releases/v1.98/q-leadgame-400-after.png), [q-match-1440-after.png](docs/releases/v1.98/q-match-1440-after.png), [q-match-400-after.png](docs/releases/v1.98/q-match-400-after.png)

## v1.97 · 9 December 2026

Model chances are more honest: recalibrated where they beat the old ones on newer games (soccer and college basketball
model-only chances, nine more NBA and NHL prop stats), with the numbers in reports/sharpness-2026-12-09.md.
Prop rows now also carry a shrunk hit rate (10 of 10 is not 100%), the market's chance and the edge against it.
New read-only /api/stats/calibration for a calibration chart on Predictions.

Pull requests: [#198](https://github.com/eisensteinerez/floodlight/pull/198)

## v1.96 · 9 December 2026

The Prop Board shows the last board it kept at once, marked with how old it is, and refreshes behind it. Its default order, Best mix, keeps two lines a player and mixes the props; Hit rate still shows every line. Games of 0 show on every chart, the chart's hover box goes away when you move off, and small captions are bigger. A player's name on the board opens their page in a new tab.

Pull requests: [#192](https://github.com/eisensteinerez/floodlight/pull/192)

Before: [lab-core-5-lab-home-1440-before.png](docs/releases/v1.96/lab-core-5-lab-home-1440-before.png), [lab-core-5-lab-home-390-before.png](docs/releases/v1.96/lab-core-5-lab-home-390-before.png), [lab-core-5-prop-board-1440-before.png](docs/releases/v1.96/lab-core-5-prop-board-1440-before.png), [lab-core-5-prop-board-390-before.png](docs/releases/v1.96/lab-core-5-prop-board-390-before.png), [lab-core-5-prop-board-nhl-1440-before.png](docs/releases/v1.96/lab-core-5-prop-board-nhl-1440-before.png), [lab-core-5-prop-board-nhl-390-before.png](docs/releases/v1.96/lab-core-5-prop-board-nhl-390-before.png)

After: [lab-core-5-lab-home-1440-after.png](docs/releases/v1.96/lab-core-5-lab-home-1440-after.png), [lab-core-5-lab-home-390-after.png](docs/releases/v1.96/lab-core-5-lab-home-390-after.png), [lab-core-5-prop-board-1440-after.png](docs/releases/v1.96/lab-core-5-prop-board-1440-after.png), [lab-core-5-prop-board-390-after.png](docs/releases/v1.96/lab-core-5-prop-board-390-after.png), [lab-core-5-prop-board-nhl-1440-after.png](docs/releases/v1.96/lab-core-5-prop-board-nhl-1440-after.png), [lab-core-5-prop-board-nhl-390-after.png](docs/releases/v1.96/lab-core-5-prop-board-nhl-390-after.png)

## v1.95 · 9 December 2026

Nothing changes on screen: a search test now opens search the way phones do (the bottom bar), and the Dec 9
regression sweep is written up.

Pull requests: [#199](https://github.com/eisensteinerez/floodlight/pull/199)

## v1.94 · 9 December 2026

NFL lines posted early in the week now show in the Lab: each is matched to the game of the week it was posted for.

Pull requests: [#197](https://github.com/eisensteinerez/floodlight/pull/197)

## v1.93 · 9 December 2026

### Predictions and Track record: the 5:40 AM review (Dec 9)

- **Chunky Floodlight v market bars.** On the Games board, the drawer and the Edge board cards, the bars are 12 px:
  gold for Floodlight and neutral grey for the market, with the value at the end. They read the kit's `--k-ours` and
  `--k-market` first, so Design's shared tokens take over when they land.
- **Track record opens on a kind with a line to draw.** A kind with saved prices on two days or more shows Units over
  time. Without prices (game picks today) the chart becomes **Record over time**: wins minus losses from settled picks,
  the W–L record as the big number, and a note that units appear once prices are saved. No price is ever made up.
- **A shorter Track record page.** A summary bar (each kind's record, units only where priced and rated, buttons to the
  chart and the list) stays under the top bar as the page scrolls. How we expected to do, each kind's record in detail,
  calibration, the breakdowns and the voided and corrected list sit behind **Show more**. Every pick starts at 20.
- **Readable small text.** "Had 1 · Yesterday" and "Our pick … v market" are 13 px in the secondary ink.
- **A one-game day.** Next up runs full width straight under the board, with a larger heading, and the one-game board
  drops its "in numbers" row, so what's coming is above the fold. Recent results follows.
- **Edge board cards use the shared `flKit.versus`** (PR 185): 13 px bars, gold for Floodlight and grey for the market,
  and "No two-sided price posted" when there is no market. The old `.pd-bar` track rules are gone. The Games board and
  the drawer bars match it: 13 px, the same gold gradient and grey.

Also: Predictions and Track record: chunky bars, W–L line, sticky summary, Next up first.

Pull requests: [#187](https://github.com/eisensteinerez/floodlight/pull/187)

After: [p8-split-nba-1280-after.png](docs/releases/v1.93/p8-split-nba-1280-after.png), [p8-split-nba-390-after.png](docs/releases/v1.93/p8-split-nba-390-after.png), [p8-split-nfl-1280-after.png](docs/releases/v1.93/p8-split-nfl-1280-after.png), [p8-split-nfl-390-after.png](docs/releases/v1.93/p8-split-nfl-390-after.png), [p8-split-soccer-1280-after.png](docs/releases/v1.93/p8-split-soccer-1280-after.png), [p8-split-soccer-390-after.png](docs/releases/v1.93/p8-split-soccer-390-after.png), [pred-drawer-1440-after.png](docs/releases/v1.93/pred-drawer-1440-after.png), [pred-drawer-390-after.png](docs/releases/v1.93/pred-drawer-390-after.png), [pred-evlog-floodlight-1440-after.png](docs/releases/v1.93/pred-evlog-floodlight-1440-after.png), [pred-evlog-floodlight-390-after.png](docs/releases/v1.93/pred-evlog-floodlight-390-after.png), [pred-evlog-stadium-gold-1440-after.png](docs/releases/v1.93/pred-evlog-stadium-gold-1440-after.png), [pred-evlog-stadium-gold-390-after.png](docs/releases/v1.93/pred-evlog-stadium-gold-390-after.png), [pred-games-1440-after.png](docs/releases/v1.93/pred-games-1440-after.png), [pred-games-390-after.png](docs/releases/v1.93/pred-games-390-after.png), [pred-record-1440-after.png](docs/releases/v1.93/pred-record-1440-after.png), [pred-record-390-after.png](docs/releases/v1.93/pred-record-390-after.png), [pred-thin-1440-after.png](docs/releases/v1.93/pred-thin-1440-after.png), [pred-thin-390-after.png](docs/releases/v1.93/pred-thin-390-after.png), [record-1440-after.png](docs/releases/v1.93/record-1440-after.png), [record-390-after.png](docs/releases/v1.93/record-390-after.png), [record-wl-1440-after.png](docs/releases/v1.93/record-wl-1440-after.png), [record-wl-390-after.png](docs/releases/v1.93/record-wl-390-after.png)

## v1.92 · 9 December 2026

A player's link opened in a new tab: Back and Close now take you to that sport's page instead of leaving Floodlight.

Pull requests: [#196](https://github.com/eisensteinerez/floodlight/pull/196)

## v1.91 · 9 December 2026

A sleeping server no longer leaves a blank wait: the app opens at once from what your browser kept, then updates
by itself when the server answers.

Pull requests: [#195](https://github.com/eisensteinerez/floodlight/pull/195)

## v1.90 · 9 December 2026

More lines in the Lab: PrizePicks is no longer asked again right after it refuses us (its last good lines show meanwhile),
and NFL lines posted early in the week for Sunday now show once they are confirmed to be for the next game.

Pull requests: [#194](https://github.com/eisensteinerez/floodlight/pull/194)

## v1.89 · 9 December 2026

Phones get a faster first screen: the Lab's code no longer runs while Home draws (it runs at your first tap), the page
no longer re-measures every chip row on each change, and the Lab no longer jumps while its code arrives.

Pull requests: [#193](https://github.com/eisensteinerez/floodlight/pull/193)

## v1.88 · 9 December 2026

Phone pass on Stadium Gold: the lit tab shows its icon again, game tiles are one dark card in a single column with no
team-colour stripes, no text is under 12 px, and Lab chips and filters are 44 px to press. Three more sideways rows fade
at the edge with more to see. The phone audit now runs in Stadium Gold at 390, 375 and 360 px.

Pull requests: [#190](https://github.com/eisensteinerez/floodlight/pull/190)

Before: [mobile-sg-football-390-before.png](docs/releases/v1.88/mobile-sg-football-390-before.png), [mobile-sg-home-1440-before.png](docs/releases/v1.88/mobile-sg-home-1440-before.png), [mobile-sg-home-390-before.png](docs/releases/v1.88/mobile-sg-home-390-before.png), [mobile-sg-lab-props-390-before.png](docs/releases/v1.88/mobile-sg-lab-props-390-before.png), [mobile-sg-landing-390-before.png](docs/releases/v1.88/mobile-sg-landing-390-before.png)

After: [mobile-sg-account-390-after.png](docs/releases/v1.88/mobile-sg-account-390-after.png), [mobile-sg-account-sheet-390-after.png](docs/releases/v1.88/mobile-sg-account-sheet-390-after.png), [mobile-sg-alerts-390-after.png](docs/releases/v1.88/mobile-sg-alerts-390-after.png), [mobile-sg-baseball-390-after.png](docs/releases/v1.88/mobile-sg-baseball-390-after.png), [mobile-sg-basketball-390-after.png](docs/releases/v1.88/mobile-sg-basketball-390-after.png), [mobile-sg-boxing-390-after.png](docs/releases/v1.88/mobile-sg-boxing-390-after.png), [mobile-sg-college-basketball-390-after.png](docs/releases/v1.88/mobile-sg-college-basketball-390-after.png), [mobile-sg-college-football-390-after.png](docs/releases/v1.88/mobile-sg-college-football-390-after.png), [mobile-sg-football-390-after.png](docs/releases/v1.88/mobile-sg-football-390-after.png), [mobile-sg-groups-390-after.png](docs/releases/v1.88/mobile-sg-groups-390-after.png), [mobile-sg-guide-390-after.png](docs/releases/v1.88/mobile-sg-guide-390-after.png), [mobile-sg-help-390-after.png](docs/releases/v1.88/mobile-sg-help-390-after.png), [mobile-sg-history-390-after.png](docs/releases/v1.88/mobile-sg-history-390-after.png), [mobile-sg-hockey-390-after.png](docs/releases/v1.88/mobile-sg-hockey-390-after.png), [mobile-sg-home-1440-after.png](docs/releases/v1.88/mobile-sg-home-1440-after.png), [mobile-sg-home-390-after.png](docs/releases/v1.88/mobile-sg-home-390-after.png), [mobile-sg-inbox-390-after.png](docs/releases/v1.88/mobile-sg-inbox-390-after.png), [mobile-sg-lab-390-after.png](docs/releases/v1.88/mobile-sg-lab-390-after.png), [mobile-sg-lab-compare-390-after.png](docs/releases/v1.88/mobile-sg-lab-compare-390-after.png), [mobile-sg-lab-explorer-390-after.png](docs/releases/v1.88/mobile-sg-lab-explorer-390-after.png), [mobile-sg-lab-matchup-390-after.png](docs/releases/v1.88/mobile-sg-lab-matchup-390-after.png), [mobile-sg-lab-props-390-after.png](docs/releases/v1.88/mobile-sg-lab-props-390-after.png), [mobile-sg-lab-trends-390-after.png](docs/releases/v1.88/mobile-sg-lab-trends-390-after.png), [mobile-sg-landing-390-after.png](docs/releases/v1.88/mobile-sg-landing-390-after.png), [mobile-sg-live-390-after.png](docs/releases/v1.88/mobile-sg-live-390-after.png), [mobile-sg-match-centre-390-after.png](docs/releases/v1.88/mobile-sg-match-centre-390-after.png), [mobile-sg-notfound-390-after.png](docs/releases/v1.88/mobile-sg-notfound-390-after.png), [mobile-sg-parlays-390-after.png](docs/releases/v1.88/mobile-sg-parlays-390-after.png), [mobile-sg-player-390-after.png](docs/releases/v1.88/mobile-sg-player-390-after.png), [mobile-sg-predictions-390-after.png](docs/releases/v1.88/mobile-sg-predictions-390-after.png), [mobile-sg-pricing-390-after.png](docs/releases/v1.88/mobile-sg-pricing-390-after.png), [mobile-sg-privacy-390-after.png](docs/releases/v1.88/mobile-sg-privacy-390-after.png), [mobile-sg-profile-390-after.png](docs/releases/v1.88/mobile-sg-profile-390-after.png), [mobile-sg-recap-390-after.png](docs/releases/v1.88/mobile-sg-recap-390-after.png), [mobile-sg-record-390-after.png](docs/releases/v1.88/mobile-sg-record-390-after.png), [mobile-sg-research-panel-390-after.png](docs/releases/v1.88/mobile-sg-research-panel-390-after.png), [mobile-sg-search-390-after.png](docs/releases/v1.88/mobile-sg-search-390-after.png), [mobile-sg-settings-390-after.png](docs/releases/v1.88/mobile-sg-settings-390-after.png), [mobile-sg-soccer-390-after.png](docs/releases/v1.88/mobile-sg-soccer-390-after.png), [mobile-sg-status-390-after.png](docs/releases/v1.88/mobile-sg-status-390-after.png), [mobile-sg-tennis-390-after.png](docs/releases/v1.88/mobile-sg-tennis-390-after.png), [mobile-sg-terms-390-after.png](docs/releases/v1.88/mobile-sg-terms-390-after.png), [mobile-sg-today-390-after.png](docs/releases/v1.88/mobile-sg-today-390-after.png), [mobile-sg-transfers-390-after.png](docs/releases/v1.88/mobile-sg-transfers-390-after.png), [mobile-sg-ufc-390-after.png](docs/releases/v1.88/mobile-sg-ufc-390-after.png)

## v1.87 · 9 December 2026

"Our prediction" no longer says the league table didn't load for matches from the all-competitions list: the table is now asked by the match's real league.
On Stadium Gold the match scoreboard is the dark card with thin team-colour edges. Goals scored in the last five is a larger gold bar chart with values and opponents.
Upcoming Soccer cards show team initials when there is no logo and Floodlight's chance wherever we have a prediction. An empty team-news panel is hidden.

Pull requests: [#188](https://github.com/eisensteinerez/floodlight/pull/188)

Before: [match-form-gold-1440-before.png](docs/releases/v1.87/match-form-gold-1440-before.png), [match-form-gold-390-before.png](docs/releases/v1.87/match-form-gold-390-before.png), [match-hero-gold-1440-before.png](docs/releases/v1.87/match-hero-gold-1440-before.png), [match-hero-gold-390-before.png](docs/releases/v1.87/match-hero-gold-390-before.png)

After: [match-form-gold-1440-after.png](docs/releases/v1.87/match-form-gold-1440-after.png), [match-form-gold-390-after.png](docs/releases/v1.87/match-form-gold-390-after.png), [match-hero-gold-1440-after.png](docs/releases/v1.87/match-hero-gold-1440-after.png), [match-hero-gold-390-after.png](docs/releases/v1.87/match-hero-gold-390-after.png)

## v1.86 · 9 December 2026

The d12 check "a game's header fits the screen" opened the first live NBA game, so it failed whenever the live schedule had no NBA game or the feed couldn't be reached.
It now runs on a fixed slate: one Lakers v Celtics game tonight, served by `_player_stub.js` only when a test asks for `slate: true`.
Tests only. The app is unchanged.

Pull requests: [#191](https://github.com/eisensteinerez/floodlight/pull/191)

## v1.85 · 9 December 2026

Lab Trends, Streaks, Matchups and Splits open on a sport that has lines today. Sports with none are greyed, and picking
one says "No NBA lines logged yet today" with a one-tap jump to the busiest sport, instead of an empty table.
Trend and streak lists keep at most 2 rows per player, every row has Watch and Add to slip, and every streak says why
with its sample size. On phones the Splits and Matchups tables become stacked cards with nothing cut off.

Pull requests: [#189](https://github.com/eisensteinerez/floodlight/pull/189)

After: [lab-matchups-stadium-gold-390-after.png](docs/releases/v1.85/lab-matchups-stadium-gold-390-after.png), [lab-splits-stadium-gold-390-after.png](docs/releases/v1.85/lab-splits-stadium-gold-390-after.png), [lab-streaks-zero-row-after.png](docs/releases/v1.85/lab-streaks-zero-row-after.png), [lab-trends-no-lines-after.png](docs/releases/v1.85/lab-trends-no-lines-after.png), [lab-trends-stadium-gold-390-after.png](docs/releases/v1.85/lab-trends-stadium-gold-390-after.png)

## v1.84 · 9 December 2026

The address "#/" now opens Home with Top plays on it; before, it fell through to the last sport's scoreboard.
The chips under a game card (win chance, moneyline, O/U) are 12.5px in the brighter secondary colour on Stadium Gold.
On wide screens, leagues with a single game sit side by side instead of leaving the rest of the row empty.
On phones, the sport pills and filter chips keep room after the last pill so it ends clear of the fade.

Pull requests: [#186](https://github.com/eisensteinerez/floodlight/pull/186)

Before: [home-root-1440-before.png](docs/releases/v1.84/home-root-1440-before.png), [home-root-390-before.png](docs/releases/v1.84/home-root-390-before.png), [scoreboard-1440-before.png](docs/releases/v1.84/scoreboard-1440-before.png)

After: [home-root-1440-after.png](docs/releases/v1.84/home-root-1440-after.png), [home-root-390-after.png](docs/releases/v1.84/home-root-390-after.png), [scoreboard-1440-after.png](docs/releases/v1.84/scoreboard-1440-after.png)

## v1.83 · 9 December 2026

Shared chart: a game of 0 draws a 4 px rounded stub in its result's colour, and `zeros: 'label'` prints the 0 even on cards. The key reads Hit / Miss / Push / Line 0.5, so green means the pick hit on Over and Under alike (Prop Board, player page, Lab workspace).
New `flKit.versus` and thick `flKit.bar` (13 px, gold v grey) for Floodlight against the market.
On phones the Lab tabs fade at the right with a chevron, and the Prop Board table fades at its right edge.

Pull requests: [#185](https://github.com/eisensteinerez/floodlight/pull/185)

Before: [followup-pbdetail-1440-before.png](docs/releases/v1.83/followup-pbdetail-1440-before.png), [followup-pbnav-390-before.png](docs/releases/v1.83/followup-pbnav-390-before.png), [followup-pbtbl-390-before.png](docs/releases/v1.83/followup-pbtbl-390-before.png), [followup-zero-1440-before.png](docs/releases/v1.83/followup-zero-1440-before.png), [followup-zero-390-before.png](docs/releases/v1.83/followup-zero-390-before.png)

After: [followup-pbdetail-1440-after.png](docs/releases/v1.83/followup-pbdetail-1440-after.png), [followup-pbnav-390-after.png](docs/releases/v1.83/followup-pbnav-390-after.png), [followup-pbtbl-390-after.png](docs/releases/v1.83/followup-pbtbl-390-after.png), [followup-zero-1440-after.png](docs/releases/v1.83/followup-zero-1440-after.png), [followup-zero-390-after.png](docs/releases/v1.83/followup-zero-390-after.png)

## v1.82 · 9 December 2026

An empty Compare offers one-tap starters from tonight's Prop Board, such as "Compare tonight's top 2 points plays" with each player's L10 record, plus the players you compared recently.
The Glossary's chart example draws at once from the last real example kept in your browser, then refreshes from tonight's board.
An empty Watchlist has a Browse the Prop Board button and a line explaining saved views.
A "+" on Prop Board rows and cards adds a line to your slip or watchlist with a short confirmation.

Pull requests: [#184](https://github.com/eisensteinerez/floodlight/pull/184)

After: [lab-tools-5-after-c5-1440.png](docs/releases/v1.82/lab-tools-5-after-c5-1440.png), [lab-tools-5-after-c5-400.png](docs/releases/v1.82/lab-tools-5-after-c5-400.png), [lab-tools-5-after-plus-400.png](docs/releases/v1.82/lab-tools-5-after-plus-400.png), [lab-tools-5-after-w5-400.png](docs/releases/v1.82/lab-tools-5-after-w5-400.png)

## v1.81 · 9 December 2026

Home's Top plays fills in right away: it no longer waits for the scoreboards, and the server reads every sport's lines
right after a deploy and keeps them between deploys.

Pull requests: [#182](https://github.com/eisensteinerez/floodlight/pull/182)

## v1.80 · 9 December 2026

On phones the Prop Board shows each line as a card with the last 10 games as bars, and the Lab tabs scroll with a fade. Filters are one-tap chips (prop, team, side, hit rate, games, confidence, sort by hit rate, edge or sample) with a count of what is shown. The detail adds Matchup, Home and away and Last 5 against the season, each with its games. The Lab overview tiles open the board already filtered, and j, k, Enter, / and Esc work on the board.

Pull requests: [#183](https://github.com/eisensteinerez/floodlight/pull/183)

Before: [lab-core-4-lab-home-1440-before.png](docs/releases/v1.80/lab-core-4-lab-home-1440-before.png), [lab-core-4-lab-home-390-before.png](docs/releases/v1.80/lab-core-4-lab-home-390-before.png), [lab-core-4-prop-board-1440-before.png](docs/releases/v1.80/lab-core-4-prop-board-1440-before.png), [lab-core-4-prop-board-390-before.png](docs/releases/v1.80/lab-core-4-prop-board-390-before.png), [lab-core-4-prop-board-390-cards-before.png](docs/releases/v1.80/lab-core-4-prop-board-390-cards-before.png), [lab-core-4-prop-board-390-sheet-before.png](docs/releases/v1.80/lab-core-4-prop-board-390-sheet-before.png)

After: [lab-core-4-lab-home-1440-after.png](docs/releases/v1.80/lab-core-4-lab-home-1440-after.png), [lab-core-4-lab-home-390-after.png](docs/releases/v1.80/lab-core-4-lab-home-390-after.png), [lab-core-4-prop-board-1440-after.png](docs/releases/v1.80/lab-core-4-prop-board-1440-after.png), [lab-core-4-prop-board-390-after.png](docs/releases/v1.80/lab-core-4-prop-board-390-after.png), [lab-core-4-prop-board-390-cards-after.png](docs/releases/v1.80/lab-core-4-prop-board-390-cards-after.png), [lab-core-4-prop-board-390-sheet-after.png](docs/releases/v1.80/lab-core-4-prop-board-390-sheet-after.png)

## v1.79 · 9 December 2026

Members shows "taking longer than expected" with Try again after 8 seconds instead of an empty grey box. Home no longer asks
FotMob, and when FotMob turns us away the site rests it for 30 minutes and keeps showing the last good tables, even after a deploy.

Pull requests: [#181](https://github.com/eisensteinerez/floodlight/pull/181)

## v1.78 · 9 December 2026

Top plays on Home now shows one play per player, mixes stats and sports, and puts lines with a readable game log ahead of "under 0.5" lines whose charts were empty.
The three cards name the opponent and date under the bars, and rows four and five get a larger chart with its line.
On a return visit the top plays draw at once from the last reading, with its time, and refresh behind it.
Small captions in the block are 12 to 13px in the brighter secondary colour.

Pull requests: [#179](https://github.com/eisensteinerez/floodlight/pull/179)

Before: [top-plays-1440-before.png](docs/releases/v1.78/top-plays-1440-before.png), [top-plays-390-before.png](docs/releases/v1.78/top-plays-390-before.png)

After: [top-plays-1440-after.png](docs/releases/v1.78/top-plays-1440-after.png), [top-plays-390-after.png](docs/releases/v1.78/top-plays-390-after.png)

## v1.77 · 9 December 2026

Glossary has a "How to read a chart" card: a live bar chart for one of tonight's lines with a colour key, plus short definitions of hit rate, edge, sample size, DvP and streak.
Watchlist lists the views you saved on the Prop Board under "My views", each in words with tonight's matching lines, one tap to reopen.
Slip has Save as image: a Stadium Gold card with each leg's L10 and season hit rates and games. No odds or payouts.
Compare, Watchlist, Slip and Glossary fit a 400px phone screen.

Pull requests: [#180](https://github.com/eisensteinerez/floodlight/pull/180)

After: [lab-tools-4-after-compare-400.png](docs/releases/v1.77/lab-tools-4-after-compare-400.png), [lab-tools-4-after-glossary-chart-1440.png](docs/releases/v1.77/lab-tools-4-after-glossary-chart-1440.png), [lab-tools-4-after-glossary-chart-400.png](docs/releases/v1.77/lab-tools-4-after-glossary-chart-400.png), [lab-tools-4-after-slip-400.png](docs/releases/v1.77/lab-tools-4-after-slip-400.png), [lab-tools-4-after-slip-image-card.png](docs/releases/v1.77/lab-tools-4-after-slip-image-card.png), [lab-tools-4-after-watchlist-views-1440.png](docs/releases/v1.77/lab-tools-4-after-watchlist-views-1440.png), [lab-tools-4-after-watchlist-views-390.png](docs/releases/v1.77/lab-tools-4-after-watchlist-views-390.png)

## v1.76 · 9 December 2026

### Predictions: the prop game log uses the shared bar chart

- On the Edge board, a prop's "Game log against the line" is now the shared bar chart (`flKit.chart`) used on Home,
  the Prop Board, Trends and the Lab: same bars, gold line, tooltip, keyboard reading and "Show as a table".
- "Try another line" still recounts over and under; moving the slider redraws the chart against the new line.
  Dragging the line on the old hand-drawn bars is gone; the slider does the same job.
- The chart is redrawn at its real width once on the page, so the labels under the bars thin out on a phone.
- Checked in Floodlight and Stadium Gold at 1440 and 390 (`tests/design/d14_evidence_log.test.js`).
- Ready for Stadium Gold as the only theme (PR 171): closing the Games drawer puts focus back on the game's row even if
  the board redrew while it was open, and two checks no longer assume another theme (the Track record heading is read
  as written, not as Stadium Gold's capitals; the edge figure is in the display face in Stadium Gold, as designed).

### Predictions: one colour pair for Floodlight v market

- The board's Floodlight v market bars, the drawer's key and the "how the number moved" lines now share one pair:
  `--pr-ours` (the gold fill flKit.mvm uses) and `--pr-mkt` (neutral grey). They read the kit's `--k-ours` and
  `--k-market` first, so Design's chart tokens take over as soon as they exist, with no change here.

### Predictions: Recent results and Next up on a thin day

- When the Games board has fewer than four games (and no filter is narrowing it), two panels follow it:
  **Recent results**, the picks graded in the last three days with a W or L chip each and a separate tally for game
  picks and player props, and **Next up**, the next six games we already have a forecast for, across sports, each
  opening its drawer.
- Both read data the page already loads (the record and the forecast list). No new source.

### Track record: Units over time, rebuilt

- One kind at a time with a Game picks / Player props switch (with the settled count on each), since the two are never
  added together. No blue line any more.
- A gold running-total line from a dashed zero line, filled green above zero and red below, one point a day, starting
  at zero the day before the first priced pick (no jump at the left edge, no end marker at the right).
- Date ticks under the chart; the tooltip (pointer, tap or arrow keys) gives that day's record, its units and the running
  total. The big number above says the total, priced picks and ROI. "Show as a table" lists every day.
- Under 10 settled picks of a kind, the chart is replaced by one line saying how many there are and why it waits.

Also: Predictions: units chart rebuilt, thin-day panels, shared bar chart, one market colour.

Pull requests: [#172](https://github.com/eisensteinerez/floodlight/pull/172)

After: [p8-split-nba-1280-after.png](docs/releases/v1.76/p8-split-nba-1280-after.png), [p8-split-nba-390-after.png](docs/releases/v1.76/p8-split-nba-390-after.png), [p8-split-nfl-1280-after.png](docs/releases/v1.76/p8-split-nfl-1280-after.png), [p8-split-nfl-390-after.png](docs/releases/v1.76/p8-split-nfl-390-after.png), [p8-split-soccer-1280-after.png](docs/releases/v1.76/p8-split-soccer-1280-after.png), [p8-split-soccer-390-after.png](docs/releases/v1.76/p8-split-soccer-390-after.png), [pred-drawer-1440-after.png](docs/releases/v1.76/pred-drawer-1440-after.png), [pred-drawer-390-after.png](docs/releases/v1.76/pred-drawer-390-after.png), [pred-evlog-floodlight-1440-after.png](docs/releases/v1.76/pred-evlog-floodlight-1440-after.png), [pred-evlog-floodlight-390-after.png](docs/releases/v1.76/pred-evlog-floodlight-390-after.png), [pred-evlog-stadium-gold-1440-after.png](docs/releases/v1.76/pred-evlog-stadium-gold-1440-after.png), [pred-evlog-stadium-gold-390-after.png](docs/releases/v1.76/pred-evlog-stadium-gold-390-after.png), [pred-games-1440-after.png](docs/releases/v1.76/pred-games-1440-after.png), [pred-games-390-after.png](docs/releases/v1.76/pred-games-390-after.png), [pred-record-1440-after.png](docs/releases/v1.76/pred-record-1440-after.png), [pred-record-390-after.png](docs/releases/v1.76/pred-record-390-after.png), [pred-thin-1440-after.png](docs/releases/v1.76/pred-thin-1440-after.png), [pred-thin-390-after.png](docs/releases/v1.76/pred-thin-390-after.png), [record-1440-after.png](docs/releases/v1.76/record-1440-after.png), [record-390-after.png](docs/releases/v1.76/record-390-after.png)

## v1.75 · 9 December 2026

The Prop Board opens faster: each sport's lines are kept warm on the server, each sport shows as soon as it arrives, and a first failure is asked again quietly before any message. Clicking a row opens the player's own page at its own address, so Back returns to the board.
The Lab home has a flat hero with the Ask the Lab search and tonight's numbers in it, and Tonight's hottest shows five players with the shared bar chart and how many games stand behind each.
Prop Board headings are larger, the Last 10 chart has more room, and names show a hover title only when they are cut short.

Pull requests: [#170](https://github.com/eisensteinerez/floodlight/pull/170)

Before: [lc3-lab-home-1440-before.png](docs/releases/v1.75/lc3-lab-home-1440-before.png), [lc3-lab-home-390-before.png](docs/releases/v1.75/lc3-lab-home-390-before.png), [lc3-prop-board-1440-before.png](docs/releases/v1.75/lc3-prop-board-1440-before.png), [lc3-prop-board-390-before.png](docs/releases/v1.75/lc3-prop-board-390-before.png)

After: [lc3-lab-home-1440-after.png](docs/releases/v1.75/lc3-lab-home-1440-after.png), [lc3-lab-home-390-after.png](docs/releases/v1.75/lc3-lab-home-390-after.png), [lc3-prop-board-1440-after.png](docs/releases/v1.75/lc3-prop-board-1440-after.png), [lc3-prop-board-390-after.png](docs/releases/v1.75/lc3-prop-board-390-after.png)

## v1.74 · 9 December 2026

What changed: Lab trends contrast check measures with motion off.

Pull requests: [#178](https://github.com/eisensteinerez/floodlight/pull/178)

## v1.73 · 9 December 2026

Prop Board rows use chunkier compact charts (96x30), and the detail pane's chart key sits above the bars so it stays in view.
Players without a headshot show their initials on their team's colour, read from today's scoreboards; purple team colours keep the plain circle.
Bars and hit-rate chips now follow one rule: green when the side picked hit, red when it missed.
Game tiles whose team crest is missing show the team's initials in a quiet disc instead of a grey dot.

Pull requests: [#177](https://github.com/eisensteinerez/floodlight/pull/177)

Before: [propboard-1440-before.png](docs/releases/v1.73/propboard-1440-before.png), [propboard-390-before.png](docs/releases/v1.73/propboard-390-before.png), [propboard-rows-1440-before.png](docs/releases/v1.73/propboard-rows-1440-before.png), [tile-mono-1440-before.png](docs/releases/v1.73/tile-mono-1440-before.png), [tile-mono-390-before.png](docs/releases/v1.73/tile-mono-390-before.png)

After: [propboard-1440-after.png](docs/releases/v1.73/propboard-1440-after.png), [propboard-390-after.png](docs/releases/v1.73/propboard-390-after.png), [propboard-rows-1440-after.png](docs/releases/v1.73/propboard-rows-1440-after.png), [tile-mono-1440-after.png](docs/releases/v1.73/tile-mono-1440-after.png), [tile-mono-390-after.png](docs/releases/v1.73/tile-mono-390-after.png)

## v1.72 · 9 December 2026

When FotMob turns us away, the Soccer and match pages stay calm: the last good league table is kept for a week and shown with its time, and an empty Lineups panel is now one line ("Lineups appear about an hour before kick-off") or ESPN's lineups when it has them.
Back from a match returns to the list you opened it from. On phones the kick-off time no longer runs under the team crests.
Floodlight against the market uses the shared gold and grey bars, and Form shows goals scored in the last five on the shared bar chart.

Pull requests: [#176](https://github.com/eisensteinerez/floodlight/pull/176)

Before: [match-gold-1440-before.png](docs/releases/v1.72/match-gold-1440-before.png), [match-gold-390-before.png](docs/releases/v1.72/match-gold-390-before.png), [soccer-gold-hub-1440-before.png](docs/releases/v1.72/soccer-gold-hub-1440-before.png), [soccer-gold-hub-390-before.png](docs/releases/v1.72/soccer-gold-hub-390-before.png)

After: [match-gold-1440-after.png](docs/releases/v1.72/match-gold-1440-after.png), [match-gold-390-after.png](docs/releases/v1.72/match-gold-390-after.png), [soccer-gold-hub-1440-after.png](docs/releases/v1.72/soccer-gold-hub-1440-after.png), [soccer-gold-hub-390-after.png](docs/releases/v1.72/soccer-gold-hub-390-after.png)

## v1.71 · 9 December 2026

Player workspace chart follows the shared chart rules: green bars for games that hit the side picked, muted red misses, grey pushes, a solid gold line with its value pill.
The 5-game average and its curve are off by default; a "5-game average" button in the key turns them on and is remembered.
Hit-rate rings, the "Last 12" spark and the Every prop chips use the same green and red. On phones the line pill gets its own gutter.

Pull requests: [#174](https://github.com/eisensteinerez/floodlight/pull/174)

Before: [workspace-chart-1440-before.png](docs/releases/v1.71/workspace-chart-1440-before.png), [workspace-chart-390-before.png](docs/releases/v1.71/workspace-chart-390-before.png), [workspace-rings-1440-before.png](docs/releases/v1.71/workspace-rings-1440-before.png), [workspace-rings-390-before.png](docs/releases/v1.71/workspace-rings-390-before.png)

After: [workspace-chart-1440-after.png](docs/releases/v1.71/workspace-chart-1440-after.png), [workspace-chart-390-after.png](docs/releases/v1.71/workspace-chart-390-after.png), [workspace-rings-1440-after.png](docs/releases/v1.71/workspace-rings-1440-after.png), [workspace-rings-390-after.png](docs/releases/v1.71/workspace-rings-390-after.png)

## v1.70 · 9 December 2026

Stadium Gold is calmer: the stadium photo is darker and sits only behind the heading, every card shares one look,
and gold is kept for what matters. Labels are larger and brighter, the sport and date buttons are tighter, and the
plays under the top three show their last ten games.

Pull requests: [#173](https://github.com/eisensteinerez/floodlight/pull/173)

Before: [sg-home-1440-before.png](docs/releases/v1.70/sg-home-1440-before.png), [sg-home-390-before.png](docs/releases/v1.70/sg-home-390-before.png), [sg-player-1440-before.png](docs/releases/v1.70/sg-player-1440-before.png), [sg-player-390-before.png](docs/releases/v1.70/sg-player-390-before.png), [sg-predictions-1440-before.png](docs/releases/v1.70/sg-predictions-1440-before.png), [sg-predictions-390-before.png](docs/releases/v1.70/sg-predictions-390-before.png), [sg-propboard-1440-before.png](docs/releases/v1.70/sg-propboard-1440-before.png), [sg-propboard-390-before.png](docs/releases/v1.70/sg-propboard-390-before.png)

After: [sg-home-1440-after.png](docs/releases/v1.70/sg-home-1440-after.png), [sg-home-390-after.png](docs/releases/v1.70/sg-home-390-after.png), [sg-player-1440-after.png](docs/releases/v1.70/sg-player-1440-after.png), [sg-player-390-after.png](docs/releases/v1.70/sg-player-390-after.png), [sg-predictions-1440-after.png](docs/releases/v1.70/sg-predictions-1440-after.png), [sg-predictions-390-after.png](docs/releases/v1.70/sg-predictions-390-after.png), [sg-propboard-1440-after.png](docs/releases/v1.70/sg-propboard-1440-after.png), [sg-propboard-390-after.png](docs/releases/v1.70/sg-propboard-390-after.png)

## v1.69 · 9 December 2026

The old address #/home opens Home again. Game tiles are one dark card with a thin team-colour edge, and their small
print is larger and easier to read. On Home, plays four and five now show a small chart of the last 10 games.
The sample card on the signed-out page uses the same bar chart as the rest of the site.

Pull requests: [#175](https://github.com/eisensteinerez/floodlight/pull/175)

Before: [gold-tiles-1440-before.png](docs/releases/v1.69/gold-tiles-1440-before.png), [gold-tiles-390-before.png](docs/releases/v1.69/gold-tiles-390-before.png), [home-rows-1440-before.png](docs/releases/v1.69/home-rows-1440-before.png), [home-rows-390-before.png](docs/releases/v1.69/home-rows-390-before.png), [landing-chart-1440-before.png](docs/releases/v1.69/landing-chart-1440-before.png), [landing-chart-390-before.png](docs/releases/v1.69/landing-chart-390-before.png)

After: [gold-tiles-1440-after.png](docs/releases/v1.69/gold-tiles-1440-after.png), [gold-tiles-390-after.png](docs/releases/v1.69/gold-tiles-390-after.png), [home-rows-1440-after.png](docs/releases/v1.69/home-rows-1440-after.png), [home-rows-390-after.png](docs/releases/v1.69/home-rows-390-after.png), [landing-chart-1440-after.png](docs/releases/v1.69/landing-chart-1440-after.png), [landing-chart-390-after.png](docs/releases/v1.69/landing-chart-390-after.png)

## v1.68 · 9 December 2026

Stadium Gold is now the one look for everyone, including anyone who had picked another theme. Settings shows it
with text size and brightness. The theme switch is gone from the menu and the profile. Win and loss in game logs
are easier to read.

Pull requests: [#171](https://github.com/eisensteinerez/floodlight/pull/171)

Before: [onetheme-home-1440-before.png](docs/releases/v1.68/onetheme-home-1440-before.png), [onetheme-home-390-before.png](docs/releases/v1.68/onetheme-home-390-before.png), [onetheme-settings-1440-before.png](docs/releases/v1.68/onetheme-settings-1440-before.png), [onetheme-settings-390-before.png](docs/releases/v1.68/onetheme-settings-390-before.png)

After: [onetheme-home-1440-after.png](docs/releases/v1.68/onetheme-home-1440-after.png), [onetheme-home-390-after.png](docs/releases/v1.68/onetheme-home-390-after.png), [onetheme-settings-1440-after.png](docs/releases/v1.68/onetheme-settings-1440-after.png), [onetheme-settings-390-after.png](docs/releases/v1.68/onetheme-settings-390-after.png)

## v1.67 · 9 December 2026

When there are no plays yet, Home shows one panel that says when lines usually go up, instead of three empty cards.
Home is shorter and in one order: top plays, the record, the featured game, today's games, the Lab.
The plays block is called "Top plays" everywhere. The transfer wire and standout lines can be switched on in "Edit your Home".

Pull requests: [#164](https://github.com/eisensteinerez/floodlight/pull/164)

Before: [home-noplays-1440-before.png](docs/releases/v1.67/home-noplays-1440-before.png), [home-noplays-390-before.png](docs/releases/v1.67/home-noplays-390-before.png), [home-order-1440-before.png](docs/releases/v1.67/home-order-1440-before.png), [home-order-390-before.png](docs/releases/v1.67/home-order-390-before.png)

After: [home-noplays-1440-after.png](docs/releases/v1.67/home-noplays-1440-after.png), [home-noplays-390-after.png](docs/releases/v1.67/home-noplays-390-after.png), [home-order-1440-after.png](docs/releases/v1.67/home-order-1440-after.png), [home-order-390-after.png](docs/releases/v1.67/home-order-390-after.png)

## v1.66 · 9 December 2026

Trend Finder's filters are now pill chips (stat, side, last N games, hit rate, home or away, rest, sample) with a result count, three sorts (hit rate, sample, edge) and a "why this trend" line on every row, such as "Over 25.5 points in 9 of last 10, 16 of 20 on the road".
Matchups ranks every defense per position over its last 10 games, with green (easy) to red (tough) rank chips and n on each row, and says plainly when there are too few games to rank.
The Splits page opens with compact cards: last 5 vs season, home and away, rest, and tough vs soft defenses.

Pull requests: [#166](https://github.com/eisensteinerez/floodlight/pull/166)

After: [lab-matchups-1440-after.png](docs/releases/v1.66/lab-matchups-1440-after.png), [lab-matchups-390-after.png](docs/releases/v1.66/lab-matchups-390-after.png), [lab-matchups-stadium-gold-1440-after.png](docs/releases/v1.66/lab-matchups-stadium-gold-1440-after.png), [lab-matchups-stadium-gold-390-after.png](docs/releases/v1.66/lab-matchups-stadium-gold-390-after.png), [lab-splits-1440-after.png](docs/releases/v1.66/lab-splits-1440-after.png), [lab-splits-390-after.png](docs/releases/v1.66/lab-splits-390-after.png), [lab-splits-stadium-gold-1440-after.png](docs/releases/v1.66/lab-splits-stadium-gold-1440-after.png), [lab-splits-stadium-gold-390-after.png](docs/releases/v1.66/lab-splits-stadium-gold-390-after.png), [lab-splits-tools-1440-after.png](docs/releases/v1.66/lab-splits-tools-1440-after.png), [lab-streaks-1440-after.png](docs/releases/v1.66/lab-streaks-1440-after.png), [lab-streaks-390-after.png](docs/releases/v1.66/lab-streaks-390-after.png), [lab-streaks-stadium-gold-1440-after.png](docs/releases/v1.66/lab-streaks-stadium-gold-1440-after.png), [lab-streaks-stadium-gold-390-after.png](docs/releases/v1.66/lab-streaks-stadium-gold-390-after.png), [lab-trend-of-the-day-1440-after.png](docs/releases/v1.66/lab-trend-of-the-day-1440-after.png), [lab-trends-1440-after.png](docs/releases/v1.66/lab-trends-1440-after.png), [lab-trends-390-after.png](docs/releases/v1.66/lab-trends-390-after.png), [lab-trends-slate-1440-after.png](docs/releases/v1.66/lab-trends-slate-1440-after.png), [lab-trends-splits-1440-after.png](docs/releases/v1.66/lab-trends-splits-1440-after.png), [lab-trends-stadium-gold-1440-after.png](docs/releases/v1.66/lab-trends-stadium-gold-1440-after.png), [lab-trends-stadium-gold-390-after.png](docs/releases/v1.66/lab-trends-stadium-gold-390-after.png)

## v1.65 · 9 December 2026

Watchlist rows and Slip legs now show the last 10 games as mini bars against the line, drawn with the site's shared bar chart (green hit, muted red miss, gold line), beside the L10 and season rates.

Pull requests: [#169](https://github.com/eisensteinerez/floodlight/pull/169)

After: [lab-tools-bars-after-slip-1440.png](docs/releases/v1.65/lab-tools-bars-after-slip-1440.png), [lab-tools-bars-after-watchlist-390.png](docs/releases/v1.65/lab-tools-bars-after-watchlist-390.png)

## v1.64 · 9 December 2026

Player charts are redrawn everywhere as one chart: chunkier rounded bars in green for a hit and muted red for a miss,
a solid gold line with its value, the number on each bar, and the opponent and date underneath on full views. Hover
or tap a bar for the date, opponent, minutes and result. Full views switch between L5, L10, L20 and Season.

Pull requests: [#168](https://github.com/eisensteinerez/floodlight/pull/168)

Before: [bars-home-1440-before.png](docs/releases/v1.64/bars-home-1440-before.png), [bars-home-390-before.png](docs/releases/v1.64/bars-home-390-before.png), [bars-player-1440-before.png](docs/releases/v1.64/bars-player-1440-before.png), [bars-player-390-before.png](docs/releases/v1.64/bars-player-390-before.png), [bars-propboard-1440-before.png](docs/releases/v1.64/bars-propboard-1440-before.png)

After: [bars-home-1440-after.png](docs/releases/v1.64/bars-home-1440-after.png), [bars-home-390-after.png](docs/releases/v1.64/bars-home-390-after.png), [bars-player-1440-after.png](docs/releases/v1.64/bars-player-1440-after.png), [bars-player-390-after.png](docs/releases/v1.64/bars-player-390-after.png), [bars-player-tooltip-after.png](docs/releases/v1.64/bars-player-tooltip-after.png), [bars-propboard-1440-after.png](docs/releases/v1.64/bars-propboard-1440-after.png)

## v1.63 · 9 December 2026

Players and games are full pages (new queue, item 1). Every game, in every sport, gets an address
(#/match/<sport>/<id>; soccer keeps #/match/<id>) that reopens it on reload and goes back to the list on close.
On wide screens the competitions rail steps aside, and the match centre fills the window.
Test: tests/design/d16_full_pages.test.js (6 checks).

Pull requests: [#161](https://github.com/eisensteinerez/floodlight/pull/161)

Before: [game-page-1440-before.png](docs/releases/v1.63/game-page-1440-before.png), [game-page-390-before.png](docs/releases/v1.63/game-page-390-before.png)

After: [game-page-1440-after.png](docs/releases/v1.63/game-page-1440-after.png), [game-page-390-after.png](docs/releases/v1.63/game-page-390-after.png)

## v1.62 · 9 December 2026

Search puts a team first when you type its nickname whole ("Lakers"), on every page. Switching to Soccer with its chip now
loads the Israeli league straight away.

Pull requests: [#167](https://github.com/eisensteinerez/floodlight/pull/167)

## v1.61 · 9 December 2026

Every prediction card now shows one set of numbers: Floodlight's chance (the one we publish and grade) against the market and the gap between them. The team model on its own sits on a quieter line below it as one ingredient of that chance. The Vikings at Patriots card showed "65%" over "Model 49%": both were real, but they read as a contradiction.
The track record has its own Predictions tab at #/predictions/record. It shows big numbers with their sample sizes, a plain read of what a losing or winning record rests on, units and hit rate over time, a breakdown by sport, confidence and prop type, and calibration. Game picks and props are never added together, and the Edge board's "How we have done" follows the same rule.
The Edge board opens on tomorrow when today is empty, without waiting on the slowest source. Grey cards stop at 8 seconds. "Checking 3 sources…" and the amber "Some sources delayed" are replaced by a quiet status dot, and the three collapsed lists are now one small "Data notes" link. The page moves much less while it loads (layout shift 0.21 to 0.03).

Pull requests: [#165](https://github.com/eisensteinerez/floodlight/pull/165)

Before: [p8-split-nfl-1280-before.png](docs/releases/v1.61/p8-split-nfl-1280-before.png), [p8-split-nfl-390-before.png](docs/releases/v1.61/p8-split-nfl-390-before.png), [pred-edges-1440-before.png](docs/releases/v1.61/pred-edges-1440-before.png), [pred-edges-390-before.png](docs/releases/v1.61/pred-edges-390-before.png), [pred-record-1440-before.png](docs/releases/v1.61/pred-record-1440-before.png), [pred-record-390-before.png](docs/releases/v1.61/pred-record-390-before.png)

After: [p8-split-nfl-1280-after.png](docs/releases/v1.61/p8-split-nfl-1280-after.png), [p8-split-nfl-390-after.png](docs/releases/v1.61/p8-split-nfl-390-after.png), [pred-edges-1440-after.png](docs/releases/v1.61/pred-edges-1440-after.png), [pred-edges-390-after.png](docs/releases/v1.61/pred-edges-390-after.png), [pred-record-1440-after.png](docs/releases/v1.61/pred-record-1440-after.png), [pred-record-390-after.png](docs/releases/v1.61/pred-record-390-after.png)

## v1.60 · 9 December 2026

On a phone, Floodlight now has an app-style tab bar along the bottom: Home, Props, Games, Search and Account. Account opens a sheet with your profile, Predictions, Live, Parlays and the rest; Predictions and Live moved there from the bar.
Text fields no longer make an iPhone zoom in, and wide tables in the research panel keep their first column in place while you scroll them.
Installed to the home screen, it opens full screen with a new icon and a launch screen in the Floodlight colours.

Pull requests: [#150](https://github.com/eisensteinerez/floodlight/pull/150)

Before: [mobile-account-390-before.png](docs/releases/v1.60/mobile-account-390-before.png), [mobile-basketball-1440-before.png](docs/releases/v1.60/mobile-basketball-1440-before.png), [mobile-basketball-390-before.png](docs/releases/v1.60/mobile-basketball-390-before.png), [mobile-home-1440-before.png](docs/releases/v1.60/mobile-home-1440-before.png), [mobile-home-390-before.png](docs/releases/v1.60/mobile-home-390-before.png), [mobile-props-1440-before.png](docs/releases/v1.60/mobile-props-1440-before.png), [mobile-props-390-before.png](docs/releases/v1.60/mobile-props-390-before.png), [mobile-search-390-before.png](docs/releases/v1.60/mobile-search-390-before.png)

After: [mobile-account-390-after.png](docs/releases/v1.60/mobile-account-390-after.png), [mobile-basketball-1440-after.png](docs/releases/v1.60/mobile-basketball-1440-after.png), [mobile-basketball-390-after.png](docs/releases/v1.60/mobile-basketball-390-after.png), [mobile-home-1440-after.png](docs/releases/v1.60/mobile-home-1440-after.png), [mobile-home-390-after.png](docs/releases/v1.60/mobile-home-390-after.png), [mobile-props-1440-after.png](docs/releases/v1.60/mobile-props-1440-after.png), [mobile-props-390-after.png](docs/releases/v1.60/mobile-props-390-after.png), [mobile-search-390-after.png](docs/releases/v1.60/mobile-search-390-after.png)

## v1.59 · 9 December 2026

Soccer opens on a matchday feed: date chips, league pills with logos (Premier League, Champions League, La Liga, Serie A, Bundesliga, Ligue 1 and MLS first), then big team-colour cards, live first. Each card shows our lean, a confidence tag and Model % against Market %, and links to the props in the Lab. A Compact switch gives one row per match under its league.
The match page has a team-colour scoreboard that shrinks to a mini-score as you scroll, tabs that scroll instead of clipping, and overview cards for key moments, our prediction, form, head to head and the table. Goal toasts sit clear of the header.
Basketball, football, hockey and baseball use the same game card with their own model's pick, and every game page gets the team-colour scoreboard. A team colour that is purple is shown as blue.
A game in any sport opens as a full page with its own address (#/match/<sport>/<id>), with logos, records, kick-off time, our pick and predicted score in the header. Countdowns use one format ("in 2h 46m"), Soccer has a Tables button, and each pick shows one Floodlight chance beside the market.

Pull requests: [#141](https://github.com/eisensteinerez/floodlight/pull/141)

Before: [matchday-mc-basketball-1440-before.png](docs/releases/v1.59/matchday-mc-basketball-1440-before.png), [matchday-mc-basketball-390-before.png](docs/releases/v1.59/matchday-mc-basketball-390-before.png), [matchday-mc-hockey-1440-before.png](docs/releases/v1.59/matchday-mc-hockey-1440-before.png), [matchday-mc-hockey-390-before.png](docs/releases/v1.59/matchday-mc-hockey-390-before.png), [matchday-soccer-hub-1440-before.png](docs/releases/v1.59/matchday-soccer-hub-1440-before.png), [matchday-soccer-hub-390-before.png](docs/releases/v1.59/matchday-soccer-hub-390-before.png), [matchday-soccer-hub-full-1440-before.png](docs/releases/v1.59/matchday-soccer-hub-full-1440-before.png), [matchday-soccer-match-live-1440-before.png](docs/releases/v1.59/matchday-soccer-match-live-1440-before.png), [matchday-soccer-match-live-390-before.png](docs/releases/v1.59/matchday-soccer-match-live-390-before.png), [matchday-soccer-match-pre-1440-before.png](docs/releases/v1.59/matchday-soccer-match-pre-1440-before.png), [matchday-soccer-match-pre-390-before.png](docs/releases/v1.59/matchday-soccer-match-pre-390-before.png)

After: [matchday-basketball-hub-1440-after.png](docs/releases/v1.59/matchday-basketball-hub-1440-after.png), [matchday-basketball-hub-390-after.png](docs/releases/v1.59/matchday-basketball-hub-390-after.png), [matchday-football-game-1440-after.png](docs/releases/v1.59/matchday-football-game-1440-after.png), [matchday-football-game-390-after.png](docs/releases/v1.59/matchday-football-game-390-after.png), [matchday-football-hub-1440-after.png](docs/releases/v1.59/matchday-football-hub-1440-after.png), [matchday-football-hub-390-after.png](docs/releases/v1.59/matchday-football-hub-390-after.png), [matchday-hockey-hub-1440-after.png](docs/releases/v1.59/matchday-hockey-hub-1440-after.png), [matchday-hockey-hub-390-after.png](docs/releases/v1.59/matchday-hockey-hub-390-after.png), [matchday-mc-basketball-1440-after.png](docs/releases/v1.59/matchday-mc-basketball-1440-after.png), [matchday-mc-basketball-390-after.png](docs/releases/v1.59/matchday-mc-basketball-390-after.png), [matchday-mc-hockey-1440-after.png](docs/releases/v1.59/matchday-mc-hockey-1440-after.png), [matchday-mc-hockey-390-after.png](docs/releases/v1.59/matchday-mc-hockey-390-after.png), [matchday-soccer-hub-1440-after.png](docs/releases/v1.59/matchday-soccer-hub-1440-after.png), [matchday-soccer-hub-390-after.png](docs/releases/v1.59/matchday-soccer-hub-390-after.png), [matchday-soccer-hub-full-1440-after.png](docs/releases/v1.59/matchday-soccer-hub-full-1440-after.png), [matchday-soccer-match-live-1440-after.png](docs/releases/v1.59/matchday-soccer-match-live-1440-after.png), [matchday-soccer-match-live-390-after.png](docs/releases/v1.59/matchday-soccer-match-live-390-after.png), [matchday-soccer-match-live-y1300-1440-after.png](docs/releases/v1.59/matchday-soccer-match-live-y1300-1440-after.png), [matchday-soccer-match-live-y1300-390-after.png](docs/releases/v1.59/matchday-soccer-match-live-y1300-390-after.png), [matchday-soccer-match-pre-1440-after.png](docs/releases/v1.59/matchday-soccer-match-pre-1440-after.png), [matchday-soccer-match-pre-390-after.png](docs/releases/v1.59/matchday-soccer-match-pre-390-after.png), [matchday-soccer-tables-1440-after.png](docs/releases/v1.59/matchday-soccer-tables-1440-after.png), [matchday-soccer-tables-390-after.png](docs/releases/v1.59/matchday-soccer-tables-390-after.png)

## v1.58 · 9 December 2026

Compare, Watchlist, Slip and Glossary now use the Lab's shared header and sport picker, each with a one-line subtitle.
Compare adds opponent rank, minutes trend, the game count beside every number, and marks the best number in each row in gold with a one-line verdict.
Slip legs show L10 and season hit rates with "Same game" and "Low sample" warnings; an all-legs record appears only when the legs actually shared games.
Watchlist sorts by what changed, best edge, best L10 hit rate or newest star, has Remove all with Undo, and keeps the L10 rate visible on phones.

Pull requests: [#163](https://github.com/eisensteinerez/floodlight/pull/163)

After: [lab-tools-3-after-compare-1440.png](docs/releases/v1.58/lab-tools-3-after-compare-1440.png), [lab-tools-3-after-compare-390.png](docs/releases/v1.58/lab-tools-3-after-compare-390.png), [lab-tools-3-after-glossary-1440.png](docs/releases/v1.58/lab-tools-3-after-glossary-1440.png), [lab-tools-3-after-slip-1440.png](docs/releases/v1.58/lab-tools-3-after-slip-1440.png), [lab-tools-3-after-slip-390.png](docs/releases/v1.58/lab-tools-3-after-slip-390.png), [lab-tools-3-after-watchlist-1440.png](docs/releases/v1.58/lab-tools-3-after-watchlist-1440.png), [lab-tools-3-after-watchlist-390.png](docs/releases/v1.58/lab-tools-3-after-watchlist-390.png)

## v1.57 · 9 December 2026

The Lab opens on the sport with the most open lines, remembers the one you pick, and says so when it switches ("No NBA lines yet, showing NHL"). Every Lab page shares one header and one width.
The Lab home shows a tile for every tool and "Tonight at a glance", with the last numbers seen painted at once instead of grey boxes.
The Prop Board shows full player names, adds quick filters (Overs only, L10 70%+, 10+ games), a column chooser and a side preview with a Full page link.

The owner now gets an alert if props stop being recorded for 30 hours (they silently stopped from Nov 24 to Dec 8).

Pull requests: [#158](https://github.com/eisensteinerez/floodlight/pull/158), [#162](https://github.com/eisensteinerez/floodlight/pull/162)

Before: [lab-core-lab-home-1440-before.png](docs/releases/v1.57/lab-core-lab-home-1440-before.png), [lab-core-lab-home-390-before.png](docs/releases/v1.57/lab-core-lab-home-390-before.png), [lab-core-prop-board-1440-before.png](docs/releases/v1.57/lab-core-prop-board-1440-before.png), [lab-core-prop-board-390-before.png](docs/releases/v1.57/lab-core-prop-board-390-before.png)

After: [lab-core-lab-home-1440-after.png](docs/releases/v1.57/lab-core-lab-home-1440-after.png), [lab-core-lab-home-390-after.png](docs/releases/v1.57/lab-core-lab-home-390-after.png), [lab-core-prop-board-1440-after.png](docs/releases/v1.57/lab-core-prop-board-1440-after.png), [lab-core-prop-board-390-after.png](docs/releases/v1.57/lab-core-prop-board-390-after.png)

## v1.56 · 9 December 2026

Shared empty state (Erez's list, item 6): flKit.empty draws every empty list with a picture, a one-line reason and the
next useful action (See today's games by default). 30 empty states in the sport lists, the UFC hub, the record
list and the filtered views moved onto it; failed loads show the error state with Try again. kit.js now loads first.
Test: tests/design/d15_empty_state.test.js (5 checks).

Pull requests: [#156](https://github.com/eisensteinerez/floodlight/pull/156)

Before: [empty-state-1440-before.png](docs/releases/v1.56/empty-state-1440-before.png), [empty-state-390-before.png](docs/releases/v1.56/empty-state-390-before.png)

After: [empty-state-1440-after.png](docs/releases/v1.56/empty-state-1440-after.png), [empty-state-390-after.png](docs/releases/v1.56/empty-state-390-after.png)

## v1.55 · 9 December 2026

A release that changes only the page now also shows "New version ready" in open tabs, and no one is left on an old copy.

Pull requests: [#160](https://github.com/eisensteinerez/floodlight/pull/160)

## v1.54 · 9 December 2026

The app loads about 50 KB less before the first screen: the Predictions page now loads when you open it, or quietly
once the first screen is up, like the Lab. Home scores 98 for speed on a phone.

Pull requests: [#159](https://github.com/eisensteinerez/floodlight/pull/159)

## v1.53 · 9 December 2026

The Lab's Splits page gains five player tools, each with a "?" and the sample size on every number: a hit-rate heatmap (stat by last 5/10/15/20/season), where tonight's line sits in the player's history, rest and travel splits, performance when a teammate sat, and the last 10 against soft or tough defenses.
Trend Finder can filter to soft or tough defenses, and the Lab home can show "Trend of the day" cards.
The Lab's trend pages now open on a sport with lines today, drop their second tab row, fix the empty "Stat allowed" pill on Matchups, and show saved research at once instead of grey rows.

Pull requests: [#157](https://github.com/eisensteinerez/floodlight/pull/157)

After: [lab-matchups-1440-after.png](docs/releases/v1.53/lab-matchups-1440-after.png), [lab-matchups-390-after.png](docs/releases/v1.53/lab-matchups-390-after.png), [lab-splits-1440-after.png](docs/releases/v1.53/lab-splits-1440-after.png), [lab-splits-390-after.png](docs/releases/v1.53/lab-splits-390-after.png), [lab-splits-tools-1440-after.png](docs/releases/v1.53/lab-splits-tools-1440-after.png), [lab-streaks-1440-after.png](docs/releases/v1.53/lab-streaks-1440-after.png), [lab-streaks-390-after.png](docs/releases/v1.53/lab-streaks-390-after.png), [lab-trend-of-the-day-1440-after.png](docs/releases/v1.53/lab-trend-of-the-day-1440-after.png), [lab-trends-1440-after.png](docs/releases/v1.53/lab-trends-1440-after.png), [lab-trends-390-after.png](docs/releases/v1.53/lab-trends-390-after.png), [lab-trends-slate-1440-after.png](docs/releases/v1.53/lab-trends-slate-1440-after.png), [lab-trends-splits-1440-after.png](docs/releases/v1.53/lab-trends-splits-1440-after.png)

## v1.52 · 9 December 2026

Footer (Erez's list, item 5): muted links in the second ink that underline on hover, instead of amber underlined defaults.
Three labelled columns (Research, Account, Policies) beside the brand, the disclaimer (text unchanged) and the version.
The footer is held to the bottom of the window on short pages and now carries the room for the phone tab bar itself.
Test: tests/design/d14_footer.test.js (7 checks).

Pull requests: [#155](https://github.com/eisensteinerez/floodlight/pull/155)

Before: [footer-1440-before.png](docs/releases/v1.52/footer-1440-before.png), [footer-390-before.png](docs/releases/v1.52/footer-390-before.png)

After: [footer-1440-after.png](docs/releases/v1.52/footer-1440-after.png), [footer-390-after.png](docs/releases/v1.52/footer-390-after.png)

## v1.51 · 9 December 2026

The market boards answer in about 2 seconds again when ESPN's schedule is unreachable (they took about 8). The Lab home no longer
asks for a research pool that does not exist when All sports is picked. A regression sweep now covers every page.

Pull requests: [#154](https://github.com/eisensteinerez/floodlight/pull/154)

## v1.50 · 9 December 2026

Predictions opens on a Games board: every game we have a forecast for, grouped by sport and league (bigger leagues first), with our chance and the market's as two bars, the edge in points, a confidence tag and a Hit or Miss once it is final. A row opens the facts behind the number: win chances, form, records, lineups, expected goals and how the number moved. The Edge board keeps its own tab at #/predictions/edges.
Pick history is now the Track record: one line per kind of pick (never added together) with hit rate, units, ROI and closing line, units over time, and hit-rate bars in Record by. A small "Our record" card sits beside Predictions and can be reused on Home and the landing page.

Pull requests: [#143](https://github.com/eisensteinerez/floodlight/pull/143)

Before: [pred-games-1440-before.png](docs/releases/v1.50/pred-games-1440-before.png), [pred-games-390-before.png](docs/releases/v1.50/pred-games-390-before.png), [record-1440-before.png](docs/releases/v1.50/record-1440-before.png), [record-390-before.png](docs/releases/v1.50/record-390-before.png)

After: [pred-drawer-1440-after.png](docs/releases/v1.50/pred-drawer-1440-after.png), [pred-drawer-390-after.png](docs/releases/v1.50/pred-drawer-390-after.png), [pred-games-1440-after.png](docs/releases/v1.50/pred-games-1440-after.png), [pred-games-390-after.png](docs/releases/v1.50/pred-games-390-after.png), [record-1440-after.png](docs/releases/v1.50/record-1440-after.png), [record-390-after.png](docs/releases/v1.50/record-390-after.png)

## v1.49 · 9 December 2026

The Lab has a Glossary page, and a small "?" beside each stat term on Compare, Watchlist and Slip says what it means.
Compare draws a bar chart per player on one scale and adds an Edge row and a Matchup row (games against the opponent, defense rank). Watchlist shows how far a line moved since you starred it and can tell you when a first line posts. Slip flags legs from the same game or team and counts how often they hit together.
The Lab tour shows once and only in the Lab, and the floating Lab dock no longer covers pages.

Pull requests: [#153](https://github.com/eisensteinerez/floodlight/pull/153)

After: [lab-compare-v2-1440-after.png](docs/releases/v1.49/lab-compare-v2-1440-after.png), [lab-compare-v2-390-after.png](docs/releases/v1.49/lab-compare-v2-390-after.png), [lab-glossary-1440-after.png](docs/releases/v1.49/lab-glossary-1440-after.png), [lab-glossary-390-after.png](docs/releases/v1.49/lab-glossary-390-after.png), [lab-slip-v2-1440-after.png](docs/releases/v1.49/lab-slip-v2-1440-after.png), [lab-slip-v2-390-after.png](docs/releases/v1.49/lab-slip-v2-390-after.png), [lab-term-tip-1440-after.png](docs/releases/v1.49/lab-term-tip-1440-after.png), [lab-tour-1440-after.png](docs/releases/v1.49/lab-tour-1440-after.png), [lab-watchlist-v2-1440-after.png](docs/releases/v1.49/lab-watchlist-v2-1440-after.png), [lab-watchlist-v2-390-after.png](docs/releases/v1.49/lab-watchlist-v2-390-after.png)

## v1.48 · 9 December 2026

The player game log's columns line up with their headings again, and every stat table has a heading row that stays put, row dividers and a faint zebra.
With a line open tonight, the game log highlights each game that cleared it and says the count ("cleared in 8 of 15 games").

Pull requests: [#152](https://github.com/eisensteinerez/floodlight/pull/152)

Before: [stat-gamelog-1440-before.png](docs/releases/v1.48/stat-gamelog-1440-before.png), [stat-gamelog-390-before.png](docs/releases/v1.48/stat-gamelog-390-before.png)

After: [stat-gamelog-1440-after.png](docs/releases/v1.48/stat-gamelog-1440-after.png), [stat-gamelog-390-after.png](docs/releases/v1.48/stat-gamelog-390-after.png)

## v1.47 · 9 December 2026

Tab bars centre the chosen tab so the edge fade never covers it.
No text under 12 px; helper notes at 13 px in a brighter grey; game-log W/L badges and period-bar numbers readable; a game's header fits phones and the side panel.

Pull requests: [#151](https://github.com/eisensteinerez/floodlight/pull/151)

Before: [read-game-1440-before.png](docs/releases/v1.47/read-game-1440-before.png), [read-game-390-before.png](docs/releases/v1.47/read-game-390-before.png), [read-gamelog-1440-before.png](docs/releases/v1.47/read-gamelog-1440-before.png), [read-gamelog-390-before.png](docs/releases/v1.47/read-gamelog-390-before.png)

After: [read-game-1440-after.png](docs/releases/v1.47/read-game-1440-after.png), [read-game-390-after.png](docs/releases/v1.47/read-game-390-after.png), [read-gamelog-1440-after.png](docs/releases/v1.47/read-gamelog-1440-after.png), [read-gamelog-390-after.png](docs/releases/v1.47/read-gamelog-390-after.png)

## v1.46 · 9 December 2026

The Lab is one organized product: a Lab navigation on every Lab page (Overview, Prop Board, Trends, Streaks, Matchups, Splits, Compare, Watchlist, Slip, Glossary), each a real #/lab/<tool> link, a Lab home with sport pills, six tool tiles with live counts and Tonight's hottest, and an index for any unknown Lab address. More tools appears once, closed.
The Prop Board at #/lab/explorer replaces Prop Explorer's table: one dense sortable row per line with L5, L10, L20, season and head-to-head hit-rate chips with their counts, the average against the line, a last-10 sparkline, the streak, the opponent's rank, our chance against the market's and the best line. Presets, filters, saved views and the address all hold the view; j and k move, Enter opens the player.
No hollow pages: with no lines open the board shows the last slate, dated, or when lines usually post with the games ahead; a source that missed its check is named with its last good reading.

Pull requests: [#149](https://github.com/eisensteinerez/floodlight/pull/149)

Before: [lab-1440-before.png](docs/releases/v1.46/lab-1440-before.png), [lab-390-before.png](docs/releases/v1.46/lab-390-before.png), [lab-explorer-1440-before.png](docs/releases/v1.46/lab-explorer-1440-before.png), [lab-explorer-390-before.png](docs/releases/v1.46/lab-explorer-390-before.png)

After: [lab-1440-after.png](docs/releases/v1.46/lab-1440-after.png), [lab-390-after.png](docs/releases/v1.46/lab-390-after.png), [lab-explorer-1440-after.png](docs/releases/v1.46/lab-explorer-1440-after.png), [lab-explorer-390-after.png](docs/releases/v1.46/lab-explorer-390-after.png)

## v1.45 · 9 December 2026

The UFC page header has an "Official site" link to ufc.com. Goal notifications show two at most and sit below the header instead of stacking over it. Home's "Scores as of" banner says how old the scores are (for example "1 h 25 min ago"), and a scoreboard that never answers no longer keeps it on "Getting the latest…": after 20 seconds it says the scoreboards are slow, with Try again.

Pull requests: [#147](https://github.com/eisensteinerez/floodlight/pull/147)

## v1.44 · 9 December 2026

The Lab's research pages now use the shared design components: sparklines, streak badges and player faces come from the kit, so they match the Prop Board and player pages.

Pull requests: [#148](https://github.com/eisensteinerez/floodlight/pull/148)

After: [lab-streaks-1440-after.png](docs/releases/v1.44/lab-streaks-1440-after.png), [lab-streaks-390-after.png](docs/releases/v1.44/lab-streaks-390-after.png), [lab-trends-1440-after.png](docs/releases/v1.44/lab-trends-1440-after.png), [lab-trends-390-after.png](docs/releases/v1.44/lab-trends-390-after.png)

## v1.43 · 9 December 2026

A player opens as a full page with a clean address, #/player/<league>/<name>-<id> (for example #/player/nba/lebron-james-1966), instead of a side drawer behind a long #/go/ address.
Back and Close return to where the player was opened; the address works when shared or loaded cold.

Pull requests: [#145](https://github.com/eisensteinerez/floodlight/pull/145)

Before: [player-page-1440-before.png](docs/releases/v1.43/player-page-1440-before.png), [player-page-390-before.png](docs/releases/v1.43/player-page-390-before.png)

After: [player-page-1440-after.png](docs/releases/v1.43/player-page-1440-after.png), [player-page-390-after.png](docs/releases/v1.43/player-page-390-after.png)

## v1.42 · 9 December 2026

ESPN started refusing date-range scoreboard requests (HTTP 400), so the date strip and the owner's schedule check now ask one day at a time, and opening a player profile by its address no longer triggers the error. The FotMob league (Israeli Premier League) is read only on the Soccer page, and not again while the server says it is resting, even after a reload. Typing in the header search on Soccer no longer filters the match list, and an exact team abbreviation such as LAL, BOS or NYK lists those teams first. The Lab's Matchup tool says a slow team lookup is slow after 8 seconds, with Try again, and the lookup's ESPN reads now run at once.

Pull requests: [#146](https://github.com/eisensteinerez/floodlight/pull/146)

## v1.41 · 9 December 2026

Prop Explorer and Home are no longer empty when a source fails. ESPN started refusing date-range schedule requests (HTTP 400), so every NBA, NFL, NHL and MLB line was held as "waiting for the schedule"; the schedule is now read one day at a time and its last good copy is kept for 12 hours, across restarts. When PrizePicks or Sleeper doesn't answer, their last good lines stay up for up to 6 hours (never past the start), marked stale with the time they were read, and the page says they may have moved.

Pull requests: [#144](https://github.com/eisensteinerez/floodlight/pull/144)

## v1.40 · 9 December 2026

Search results open the row you pressed. Before, results that arrived late (the tennis lookup) could redraw the list between your press and release, so "Profile" on Lionel Messi opened the tennis player Lionel Noviski, or nothing at all. A link like #/search/Lionel Messi now opens search with that name filled in, instead of "We can't find that page".

Pull requests: [#137](https://github.com/eisensteinerez/floodlight/pull/137)

## v1.39 · 9 December 2026

The shared component library: faces with monogram fallback, streak badges, the confidence pill, Floodlight against the market, the filter bar, a sortable virtual data table and tab bars that scroll with fades.
Every piece is documented in docs/components.md and shown on #/styleguide; other threads build on it instead of copying it.

Pull requests: [#140](https://github.com/eisensteinerez/floodlight/pull/140)

After: [kit-dt-1440-after.png](docs/releases/v1.39/kit-dt-1440-after.png), [kit-dt-390-after.png](docs/releases/v1.39/kit-dt-390-after.png), [kit-fbar-1440-after.png](docs/releases/v1.39/kit-fbar-1440-after.png), [kit-fbar-390-after.png](docs/releases/v1.39/kit-fbar-390-after.png), [kit-mvm-1440-after.png](docs/releases/v1.39/kit-mvm-1440-after.png), [kit-mvm-390-after.png](docs/releases/v1.39/kit-mvm-390-after.png), [kit-states-1440-after.png](docs/releases/v1.39/kit-states-1440-after.png), [kit-states-390-after.png](docs/releases/v1.39/kit-states-390-after.png), [kit-v3-1440-after.png](docs/releases/v1.39/kit-v3-1440-after.png), [kit-v3-390-after.png](docs/releases/v1.39/kit-v3-390-after.png)

## v1.38 · 9 December 2026

The Lab's research pages each have their own address and link: Trend Finder, Streaks, Matchups and the new Splits page. Trend Finder results read as plain sentences ("Over 24.5 points in 8 of the last 10 games") with a minimum-games filter, Streaks carries hit and miss streak badges, and every Matchups cell shows its sample on hover or focus.
Splits puts home and away, rest, the opponent and the last 5, 10 and 20 games in one table beside the game-log chart. Before lines post, every page shows the last slate, labelled with its date, instead of an empty page.
The Matchup workspace no longer hangs on "Loading…": after 8 seconds it says the lookup is slow and offers Try again.

Pull requests: [#142](https://github.com/eisensteinerez/floodlight/pull/142)

Before: [lab-matchups-1440-before.png](docs/releases/v1.38/lab-matchups-1440-before.png), [lab-matchups-390-before.png](docs/releases/v1.38/lab-matchups-390-before.png), [lab-trends-1440-before.png](docs/releases/v1.38/lab-trends-1440-before.png), [lab-trends-390-before.png](docs/releases/v1.38/lab-trends-390-before.png)

After: [lab-matchups-1440-after.png](docs/releases/v1.38/lab-matchups-1440-after.png), [lab-matchups-390-after.png](docs/releases/v1.38/lab-matchups-390-after.png), [lab-splits-1440-after.png](docs/releases/v1.38/lab-splits-1440-after.png), [lab-splits-390-after.png](docs/releases/v1.38/lab-splits-390-after.png), [lab-streaks-1440-after.png](docs/releases/v1.38/lab-streaks-1440-after.png), [lab-streaks-390-after.png](docs/releases/v1.38/lab-streaks-390-after.png), [lab-trends-1440-after.png](docs/releases/v1.38/lab-trends-1440-after.png), [lab-trends-390-after.png](docs/releases/v1.38/lab-trends-390-after.png), [lab-trends-slate-1440-after.png](docs/releases/v1.38/lab-trends-slate-1440-after.png), [lab-trends-splits-1440-after.png](docs/releases/v1.38/lab-trends-splits-1440-after.png)

## v1.37 · 9 December 2026

The prop board is a dense pro table: best line, a last-10 sparkline against the line, L5/L10/L20 chips, our lean with the chance, edge, grade.
The filter bar stays under the top bar while the board scrolls; phones get compact cards.
Shared flKit.spark; no layout shift on the Lab and Predictions.

Pull requests: [#138](https://github.com/eisensteinerez/floodlight/pull/138)

Before: [board-props-1440-before.png](docs/releases/v1.37/board-props-1440-before.png), [board-props-390-before.png](docs/releases/v1.37/board-props-390-before.png)

After: [board-props-1440-after.png](docs/releases/v1.37/board-props-1440-after.png), [board-props-1440-scrolled-after.png](docs/releases/v1.37/board-props-1440-scrolled-after.png), [board-props-390-after.png](docs/releases/v1.37/board-props-390-after.png)

## v1.36 · 9 December 2026

The signed-out page is rebuilt: a bigger opening, a working sample of the prop board and a player's game log, the record
in four figures, three features, how it works, plans and questions. Plans and prices are unchanged.
Home now opens on today's three best plays as cards with the last-10 hit rate and those ten games drawn beside it, then
the record as a strip of figures, trending props and today's games. A block still empty after 8 seconds offers "Try again".

Pull requests: [#139](https://github.com/eisensteinerez/floodlight/pull/139)

Before: [premium-home-1440-before.png](docs/releases/v1.36/premium-home-1440-before.png), [premium-home-390-before.png](docs/releases/v1.36/premium-home-390-before.png), [premium-landing-1440-before.png](docs/releases/v1.36/premium-landing-1440-before.png), [premium-landing-390-before.png](docs/releases/v1.36/premium-landing-390-before.png)

After: [premium-home-1440-after.png](docs/releases/v1.36/premium-home-1440-after.png), [premium-home-390-after.png](docs/releases/v1.36/premium-home-390-after.png), [premium-landing-1440-after.png](docs/releases/v1.36/premium-landing-1440-after.png), [premium-landing-390-after.png](docs/releases/v1.36/premium-landing-390-after.png)

## v1.35 · 9 December 2026

The Lab has three new pages. Compare lines up 2 to 4 players on one stat with their game logs on one chart. Watchlist shows tonight's lines for the players you starred and what changed since your last visit. Slip Builder (research only) shows how your legs have done alone and, when they share games, together.
Every line can be compared, watched, added to the slip or shared from its quick actions, and a glossary, keyboard shortcuts ("?") and a short first-visit tour explain the Lab's numbers.

Pull requests: [#136](https://github.com/eisensteinerez/floodlight/pull/136)

After: [lab-compare-1440-after.png](docs/releases/v1.35/lab-compare-1440-after.png), [lab-glossary-1440-after.png](docs/releases/v1.35/lab-glossary-1440-after.png), [lab-slip-1440-after.png](docs/releases/v1.35/lab-slip-1440-after.png), [lab-slip-390-after.png](docs/releases/v1.35/lab-slip-390-after.png), [lab-watchlist-1440-after.png](docs/releases/v1.35/lab-watchlist-1440-after.png)

## v1.34 · 9 December 2026

Home's grey loading bars now give way within 8 seconds. Before, "Our record" beside Top plays stayed grey for more than 13 seconds when its source was slow. After 8 seconds, each block says what's late and offers Try again, in a box the same height so nothing below jumps.

Pull requests: [#135](https://github.com/eisensteinerez/floodlight/pull/135)

## v1.33 · 9 December 2026

New report: our model against the closing market on held-out soccer, NBA and college basketball games, and on our own published picks.
The market scores better everywhere; the model's soccer and college leans are priced in by the close more often than not (56% and 53%).
Nothing was switched on.

Pull requests: [#134](https://github.com/eisensteinerez/floodlight/pull/134)

## v1.32 · 8 December 2026

New /api/record/stats gives the track record in a shape pages can chart: hit rate by confidence tag, sport and prop type, a reliability table and units over time.
Every figure carries its sample size; groups under 25 graded picks show counts only.
Shape documented in docs/api-record-stats.md.

Pull requests: [#133](https://github.com/eisensteinerez/floodlight/pull/133)

## v1.31 · 8 December 2026

Soccer keeps every league's matches when some scoreboards are late. Before, one refresh where most leagues didn't answer (often right after closing a match) emptied the list to "Nothing has loaded yet", and the live count fell from 16 to 3 or 4. A late league now keeps its last good matches for the same day, and the list's "Scores as of" time moves only when a scoreboard actually answers.

Pull requests: [#132](https://github.com/eisensteinerez/floodlight/pull/132)

## v1.30 · 8 December 2026

"Admin mode" now shows only while the server confirms you're signed in as an admin. If you sign out in another tab, or your session ends while the page is open, Admin mode leaves as soon as you come back to the tab (or within 5 minutes), and the page shows you as signed out.

Pull requests: [#131](https://github.com/eisensteinerez/floodlight/pull/131)

## v1.29 · 8 December 2026

Floodlight is the new default theme: near-black layered surfaces, one amber accent, self-hosted Inter with tabular figures.
Slim top bar, pill sport tabs, a ⌘K hint, one flat card with a 1 px hover lift, small uppercase labels.
Broken team logos become monograms; developer messages are gone; skeletons give way after 8 s.

Pull requests: [#129](https://github.com/eisensteinerez/floodlight/pull/129)

Before: [pro-basketball-1440-before.png](docs/releases/v1.29/pro-basketball-1440-before.png), [pro-basketball-390-before.png](docs/releases/v1.29/pro-basketball-390-before.png), [pro-cmdk-1440-before.png](docs/releases/v1.29/pro-cmdk-1440-before.png), [pro-cmdk-390-before.png](docs/releases/v1.29/pro-cmdk-390-before.png), [pro-home-1440-before.png](docs/releases/v1.29/pro-home-1440-before.png), [pro-home-390-before.png](docs/releases/v1.29/pro-home-390-before.png), [pro-predictions-1440-before.png](docs/releases/v1.29/pro-predictions-1440-before.png), [pro-predictions-390-before.png](docs/releases/v1.29/pro-predictions-390-before.png), [pro-props-1440-before.png](docs/releases/v1.29/pro-props-1440-before.png), [pro-props-390-before.png](docs/releases/v1.29/pro-props-390-before.png)

After: [pro-basketball-1440-after.png](docs/releases/v1.29/pro-basketball-1440-after.png), [pro-basketball-390-after.png](docs/releases/v1.29/pro-basketball-390-after.png), [pro-cmdk-1440-after.png](docs/releases/v1.29/pro-cmdk-1440-after.png), [pro-cmdk-390-after.png](docs/releases/v1.29/pro-cmdk-390-after.png), [pro-home-1440-after.png](docs/releases/v1.29/pro-home-1440-after.png), [pro-home-390-after.png](docs/releases/v1.29/pro-home-390-after.png), [pro-predictions-1440-after.png](docs/releases/v1.29/pro-predictions-1440-after.png), [pro-predictions-390-after.png](docs/releases/v1.29/pro-predictions-390-after.png), [pro-props-1440-after.png](docs/releases/v1.29/pro-props-1440-after.png), [pro-props-390-after.png](docs/releases/v1.29/pro-props-390-after.png)

## v1.28 · 8 December 2026

After a deploy, an open Floodlight now moves to the new version by itself: on your next change of page, or at once if the tab is in the background. It never reloads while you're typing, and "Refresh" still does it right away. Before, the old version kept running until you pressed Refresh, so a merged change could look missing. A new Deploy check also confirms after each deploy that the live site reports the commit that was just deployed.

Pull requests: [#130](https://github.com/eisensteinerez/floodlight/pull/130)

## v1.27 · 8 December 2026

When FotMob turns our requests away, the Israeli league table and fixtures now say so where they would have been and give the time we will check again. Before, the page showed a skeleton that never finished and kept asking. The server waits 30 minutes before asking FotMob again and tells the page how long that is. Nothing keeps retrying in the meantime.

Pull requests: [#128](https://github.com/eisensteinerez/floodlight/pull/128)

## v1.26 · 8 December 2026

The "Back to results for …" bar no longer stays on screen. It goes after 8 seconds (it waits while your pointer or keyboard is on it), or as soon as you click anywhere else or move to another page. Its × or Esc closes it right away, and both of its buttons are now 44 px tall.

Pull requests: [#127](https://github.com/eisensteinerez/floodlight/pull/127)

## v1.25 · 8 December 2026

The props meter was tested on two seasons of real box scores (NBA points, MLB strikeouts, soccer shots and shots on target).
Calibration maps are on for MLB strikeouts and soccer shots and shots on target, where held-out log loss and Brier both improved.
NBA points is unchanged: no map beat it.

Pull requests: [#123](https://github.com/eisensteinerez/floodlight/pull/123)

## v1.24 · 8 December 2026

Pick history now says how sure its figures are.
Under 100 graded picks the card and tables say "Limited sample"; under 25 no calibration gap or chart is drawn.
The calibration gap and each table row carry a likely range (95%, Wilson).

Pull requests: [#126](https://github.com/eisensteinerez/floodlight/pull/126)

After: [r5-record-limited-1440-after.png](docs/releases/v1.24/r5-record-limited-1440-after.png), [r5-record-limited-390-after.png](docs/releases/v1.24/r5-record-limited-390-after.png)

## v1.23 · 8 December 2026

Prop Explorer is now a page of its own, at #/lab/explorer. Before, it opened under the Lab with the Lab's sections above it, so you scrolled through two pages at once. "Back to the Lab" and the browser's Back both return to the Lab, and a shared link opens Prop Explorer directly.

Pull requests: [#125](https://github.com/eisensteinerez/floodlight/pull/125)

Before: [prop-explorer-1280-before.png](docs/releases/v1.23/prop-explorer-1280-before.png), [prop-explorer-390-before.png](docs/releases/v1.23/prop-explorer-390-before.png)

After: [prop-explorer-1280-after.png](docs/releases/v1.23/prop-explorer-1280-after.png), [prop-explorer-390-after.png](docs/releases/v1.23/prop-explorer-390-after.png)

## v1.22 · 8 December 2026

Screen readers now hear where they land after every page change, and focus starts at the new page's heading. Day pills,
game cards and the search box have names that match what is on screen; chips and small buttons are 44 px on phones;
the sports row and day strip work with the arrow keys; phone panels close when pulled down by their header.
Trust and data and the Lab no longer wait for ever when a source is silent: after 12 seconds they say so, with Try again.

Pull requests: [#120](https://github.com/eisensteinerez/floodlight/pull/120)

Before: [a11y-lab-trends-slow-1280-before.png](docs/releases/v1.22/a11y-lab-trends-slow-1280-before.png), [a11y-prop-explorer-390-before.png](docs/releases/v1.22/a11y-prop-explorer-390-before.png), [a11y-research-panel-390-before.png](docs/releases/v1.22/a11y-research-panel-390-before.png), [a11y-route-focus-1280-before.png](docs/releases/v1.22/a11y-route-focus-1280-before.png), [a11y-trust-slow-1280-before.png](docs/releases/v1.22/a11y-trust-slow-1280-before.png)

After: [a11y-lab-trends-slow-1280-after.png](docs/releases/v1.22/a11y-lab-trends-slow-1280-after.png), [a11y-prop-explorer-390-after.png](docs/releases/v1.22/a11y-prop-explorer-390-after.png), [a11y-research-panel-390-after.png](docs/releases/v1.22/a11y-research-panel-390-after.png), [a11y-route-focus-1280-after.png](docs/releases/v1.22/a11y-route-focus-1280-after.png), [a11y-trust-slow-1280-after.png](docs/releases/v1.22/a11y-trust-slow-1280-after.png)

## v1.21 · 8 December 2026

Two pinned browser tests (p3_parity, p6_model) now pin the game models with the v2 switch-on and the fitted blends turned off inside the test.
They went red after PR 115 switched on the soccer low-score correction; the switch-on itself is checked by its own tests.

Pull requests: [#124](https://github.com/eisensteinerez/floodlight/pull/124)

## v1.20 · 8 December 2026

After a player page, the sports row (Soccer, Football, Basketball and the rest) is back and clickable. Before, a player left open behind Home kept the row hidden until you reloaded.

Pull requests: [#122](https://github.com/eisensteinerez/floodlight/pull/122)

## v1.19 · 8 December 2026

The first visit no longer opens on a blank screen. The Floodlight logo, a skeleton header and skeleton cards appear right away (about 0.2 s on a slow phone connection, down from 2.5 s), and the app replaces them once it is ready. If that takes longer than 12 seconds, the screen says so and offers Try again.
The Lab, Prop Explorer, the Lab tools and boards now load the first time you open them, or quietly once the first screen is up. That takes 58 KB (gzip) off the first load: 842 KB down to 784 KB.

Pull requests: [#121](https://github.com/eisensteinerez/floodlight/pull/121)

Before: [cold-load-1280-before.png](docs/releases/v1.19/cold-load-1280-before.png), [cold-load-390-before.png](docs/releases/v1.19/cold-load-390-before.png)

After: [cold-load-1280-after.png](docs/releases/v1.19/cold-load-1280-after.png), [cold-load-390-after.png](docs/releases/v1.19/cold-load-390-after.png)

## v1.18 · 8 December 2026

A held-out backtest on real past ESPN results (4,013 soccer, 7,403 college basketball and 1,540 NBA games) decided which v2 model changes go live.
On for everyone: the soccer low-score correction and the college basketball poll prior (both lowered held-out log loss and Brier), plus fitted model-and-market blends for the NBA and college basketball.
Still off: positional injuries (no past injury reports to test on) and a fitted soccer blend (it did not pass on all three outcomes).

Pull requests: [#115](https://github.com/eisensteinerez/floodlight/pull/115)

## v1.17 · 8 December 2026

Prop Explorer's research panel adds the model's spread of outcomes with the over, under and push shares and the last games, plus matchup, role and minutes, and a price strip with line moves.
Our range and the factors that moved the number show when props model v2 is on. Opponent defence and games without a teammate are left out with the reason, because no source for them is read.
The new code loads only when a panel first opens.

Pull requests: [#119](https://github.com/eisensteinerez/floodlight/pull/119)

Before: [research-panel-1440-before.png](docs/releases/v1.17/research-panel-1440-before.png), [research-panel-390-before.png](docs/releases/v1.17/research-panel-390-before.png)

After: [research-deep-1440-after.png](docs/releases/v1.17/research-deep-1440-after.png), [research-deep-390-after.png](docs/releases/v1.17/research-deep-390-after.png), [research-deep-v2-1440-after.png](docs/releases/v1.17/research-deep-v2-1440-after.png)

## v1.16 · 8 December 2026

Design v2 re-check of U3, U6, U7 and U8 fixed three clipping bugs.
At 390 px the Prop explorer's empty state no longer pushes the page off screen, and the player page's action row scrolls with a fade instead of being cut.
In Stadium Gold, soccer team names shrink before they break mid-word. U6 and U8 now also catch overflow that an ancestor hides.

Pull requests: [#118](https://github.com/eisensteinerez/floodlight/pull/118)

Before: [recheck-lab-empty-390-before.png](docs/releases/v1.16/recheck-lab-empty-390-before.png), [recheck-player-actions-390-before.png](docs/releases/v1.16/recheck-player-actions-390-before.png), [recheck-soccer-names-1280-before.png](docs/releases/v1.16/recheck-soccer-names-1280-before.png)

After: [recheck-lab-empty-390-after.png](docs/releases/v1.16/recheck-lab-empty-390-after.png), [recheck-player-actions-390-after.png](docs/releases/v1.16/recheck-player-actions-390-after.png), [recheck-soccer-names-1280-after.png](docs/releases/v1.16/recheck-soccer-names-1280-after.png)

## v1.15 · 8 December 2026

Team crests and player pictures now come from Floodlight's own server and are kept for a week; a crest that can't be found shows the team's initials instead of a gap.
When FotMob or Kalshi doesn't answer, the last good table or price is shown with how old it is, and "Some data delayed" says which source. Kalshi is asked at most once every 90 seconds per query.
Anything still loading after 8 seconds now says "This is taking longer than expected" with Try again. Opening the Members page without admin rights says it is for admins.

Pull requests: [#117](https://github.com/eisensteinerez/floodlight/pull/117)

Before: [home-before-1280.png](docs/releases/v1.15/home-before-1280.png), [home-before-390.png](docs/releases/v1.15/home-before-390.png)

After: [home-after-1280.png](docs/releases/v1.15/home-after-1280.png), [home-after-390.png](docs/releases/v1.15/home-after-390.png)

## v1.14 · 8 December 2026

The signed-out landing page moves to design system v2: the hero example reads like the prop card (hit and miss bars, the line colour, toned Last 5/10/20 tiles) and the headline is shorter.
The four features sit in a two by two grid; the record's tiers are kit tags and its loading turns into a slow state with Try again after 12 seconds.
Fixes: the header's "Try it free" fits a 390 px phone, plan prices lose a stray 90 px gap, Home's top plays fit 320 px, and Chrono draws the line in ink.

Pull requests: [#116](https://github.com/eisensteinerez/floodlight/pull/116)

Before: [landing-1280-before.png](docs/releases/v1.14/landing-1280-before.png), [landing-1280-full-before.png](docs/releases/v1.14/landing-1280-full-before.png), [landing-390-before.png](docs/releases/v1.14/landing-390-before.png)

After: [landing-1280-after.png](docs/releases/v1.14/landing-1280-after.png), [landing-1280-full-after.png](docs/releases/v1.14/landing-1280-full-after.png), [landing-390-after.png](docs/releases/v1.14/landing-390-after.png)

## v1.13 · 8 December 2026

A soccer match with no usable league table (Atlético Madrid v Tenerife in the Copa del Rey) can now predict from each side's own last 10 results in all competitions.
It is labelled "Lower confidence" and says the numbers are not adjusted for the level of opposition.
With fewer than 5 results a side it still says not enough data. Switched on only with game models v2.

Pull requests: [#114](https://github.com/eisensteinerez/floodlight/pull/114)

After: [r2-lower-confidence-1280-after.png](docs/releases/v1.13/r2-lower-confidence-1280-after.png), [r2-lower-confidence-390-after.png](docs/releases/v1.13/r2-lower-confidence-390-after.png)

## v1.12 · 8 December 2026

The track record's calibration section now shows a reliability diagram with a gap stem from each dot to the diagonal.
Three tiles above it give the overall calibration gap, the average gap per range, and a verdict decided by the 95% range.
The pick history's two-records card adds a calibration gap line once 25 picks are graded.
Both are kit components, shown on the styleguide page.

Pull requests: [#113](https://github.com/eisensteinerez/floodlight/pull/113)

After: [r4-calibration-1440-after.png](docs/releases/v1.12/r4-calibration-1440-after.png), [r4-calibration-390-after.png](docs/releases/v1.12/r4-calibration-390-after.png), [r4-styleguide-calibration-1440-after.png](docs/releases/v1.12/r4-styleguide-calibration-1440-after.png)

## v1.11 · 8 December 2026

Every new pick, game or player prop, now saves three chances from the moment it is published: the model's own, the
market's with the bookmaker margin removed, and the one shown on the site. Older picks are marked "before
versioning" rather than filled in. This makes future calibration and backtests measurable on real picks.

Pull requests: [#112](https://github.com/eisensteinerez/floodlight/pull/112)

## v1.10 · 8 December 2026

Predictions cards now show the last 5, 10 and 20 hit rates as chips with their counts (7/10), the evidence grade as a badge, and the edge and rank in the interface figures (Stadium Gold keeps its gold display figures); the two chance bars are thinner on one scale.
In the match centre the section links are quiet, with the gold line only under the one you're on.
On phones the game's Share, Follow game and Hide score buttons sit on one row (Share as an icon), and the two Follow buttons use the short team names so both fit on one line.

Pull requests: [#111](https://github.com/eisensteinerez/floodlight/pull/111)

Before: [match-1280-before.png](docs/releases/v1.10/match-1280-before.png), [match-390-before.png](docs/releases/v1.10/match-390-before.png), [pred-card-1280-before.png](docs/releases/v1.10/pred-card-1280-before.png)

After: [match-1280-after.png](docs/releases/v1.10/match-1280-after.png), [match-390-after.png](docs/releases/v1.10/match-390-after.png), [pred-card-1280-after.png](docs/releases/v1.10/pred-card-1280-after.png)

## v1.9 · 8 December 2026

Home "Today" now opens with Top plays: the five best open lines by supported edge (the same ranking as Predictions), each with Floodlight's chance, the edge, the last-10 hit rate with its count, and the evidence grade.
Beside them, Our record from Pick history, with game picks and player props apart: each hit rate with its likely range, the hits and misses, and "Limited sample" under 100 graded; under 25 only hits and misses.
The separate Best edge card is no longer repeated while Top plays is on (it comes back if Top plays is switched off in Edit your Home), and its figures no longer clip.

Pull requests: [#110](https://github.com/eisensteinerez/floodlight/pull/110)

Before: [home-1280-before.png](docs/releases/v1.9/home-1280-before.png), [home-390-before.png](docs/releases/v1.9/home-390-before.png)

After: [home-1280-after.png](docs/releases/v1.9/home-1280-after.png), [home-390-after.png](docs/releases/v1.9/home-390-after.png)

## v1.8 · 8 December 2026

The greeting uses your display name (or your first name, or no name), never a username. Admin mode lives only in the account menu, so no "Admin" pill floats over the page.
Long player names wrap between words in at most two lines. A match's tab strip scrolls sideways with faded edges, and an open match has its own address (#/match/<id>) to share. On TV now has a TV icon.
Player props the Predictions page shows are no longer thrown away when the lines board fails to load: the last good board checks them, or they wait for the next one.

Pull requests: [#109](https://github.com/eisensteinerez/floodlight/pull/109)

Before: [long-name-before-390.png](docs/releases/v1.8/long-name-before-390.png), [match-tabs-before-390.png](docs/releases/v1.8/match-tabs-before-390.png)

After: [long-name-after-390.png](docs/releases/v1.8/long-name-after-390.png), [match-tabs-after-390.png](docs/releases/v1.8/match-tabs-after-390.png)

## v1.7 · 8 December 2026

Behind the game-models test switch: a cup match with no table, form or price can now be predicted from the league
table both teams play in, when the site has it. Teams from different leagues are never compared this way, so those
matches still say there isn't enough data. Nothing changes for visitors until graded matches show it helps.

Pull requests: [#108](https://github.com/eisensteinerez/floodlight/pull/108)

## v1.6 · 8 December 2026

No more mixed messages: Soccer no longer says "Nothing has loaded yet" above a full list of matches, and the "Some data delayed" badge only shows when the page you're on is actually missing data.
"Hot right now" and the Lab's "Start with tonight's hottest" never stay grey: after 8 seconds they say "No hot reads yet today" and link to the Lab.
Prop Explorer puts lines held back by a slow source into one line ("156 lines hidden while schedules reload") that opens on request, and each row opens its player. It no longer brings back an old player search, and every view has its own shareable address.
Fixed two requests ESPN was rejecting: the NFL schedule and league tables for matches without a league.

Pull requests: [#107](https://github.com/eisensteinerez/floodlight/pull/107)

Before: [soccer-some-late-before-1280.png](docs/releases/v1.6/soccer-some-late-before-1280.png)

After: [explorer-held-after-1280.png](docs/releases/v1.6/explorer-held-after-1280.png), [home-hot-empty-after-1280.png](docs/releases/v1.6/home-hot-empty-after-1280.png), [soccer-some-late-after-1280.png](docs/releases/v1.6/soccer-some-late-after-1280.png)

## v1.5 · 8 December 2026

The track record now shows game picks and player props as two separate records, on the landing page, in Pick history
and on the share picture, each with a fair comparison: always backing the market favourite for games, the break-even
rate at the price for props. Hit rates and ROI show a likely range, every pick shows its model version, and a Model
changelog lists what changed and when.

Pull requests: [#105](https://github.com/eisensteinerez/floodlight/pull/105)

After: [p9-history-record-1440-after.png](docs/releases/v1.5/p9-history-record-1440-after.png), [p9-history-record-390-after.png](docs/releases/v1.5/p9-history-record-390-after.png), [p9-landing-record-1440-after.png](docs/releases/v1.5/p9-landing-record-1440-after.png), [p9-landing-record-390-after.png](docs/releases/v1.5/p9-landing-record-390-after.png)

## v1.4 · 8 December 2026

Prop Explorer, redesigned on design system v2: a denser table in one type family, with each hit rate as a coloured chip that always shows the count (7/10), and the evidence grade as a badge.
Press the L10, Supported edge, Evidence or Starts heading to sort; one tap on a statistic or provider chip filters the board.
On phones each line is a compact card (about a third of the old height), with sort, save and filters on one row. If the lines take more than 12 seconds, the skeleton gives way to a "Try again".

Pull requests: [#106](https://github.com/eisensteinerez/floodlight/pull/106)

Before: [board-1280-before.png](docs/releases/v1.4/board-1280-before.png), [board-390-before.png](docs/releases/v1.4/board-390-before.png)

After: [board-1280-after.png](docs/releases/v1.4/board-1280-after.png), [board-390-after.png](docs/releases/v1.4/board-390-after.png)

## v1.3 · 8 December 2026

Player page, redesigned on design system v2: a compact header (name on one line, actions beside it on wide screens) so tonight's line is in the first screen.
The line card now shows Floodlight's chance, the evidence grade and the supported edge together, then the L5 / L10 / L20 / vs-opponent / Season hit rates and the game log against the line, with a slider to try another line.
A "Floodlight projection" panel beside it gives the expected figure, the usual range, our chance against the market, and minutes L5 vs L20. When a player has several lines tonight, chips pick which one the card shows.

Pull requests: [#104](https://github.com/eisensteinerez/floodlight/pull/104)

Before: [player-1280-before.png](docs/releases/v1.3/player-1280-before.png), [player-390-before.png](docs/releases/v1.3/player-390-before.png)

After: [player-1280-after.png](docs/releases/v1.3/player-1280-after.png), [player-390-after.png](docs/releases/v1.3/player-390-after.png)

## v1.2 · 8 December 2026

Every prediction now shows the model's own chance, the market's chance and the gap between them, so you can see where
Floodlight disagrees with the books. The chances themselves are unchanged: the new soccer, basketball and football
model changes stay off until graded games show they are better.

Pull requests: [#103](https://github.com/eisensteinerez/floodlight/pull/103)

After: [p8-split-nba-1280-after.png](docs/releases/v1.2/p8-split-nba-1280-after.png), [p8-split-nba-390-after.png](docs/releases/v1.2/p8-split-nba-390-after.png), [p8-split-nfl-1280-after.png](docs/releases/v1.2/p8-split-nfl-1280-after.png), [p8-split-nfl-390-after.png](docs/releases/v1.2/p8-split-nfl-390-after.png), [p8-split-soccer-1280-after.png](docs/releases/v1.2/p8-split-soccer-1280-after.png), [p8-split-soccer-390-after.png](docs/releases/v1.2/p8-split-soccer-390-after.png)

## v1.1 · 8 December 2026

The track record's 71% vs 63% gap is all player props (one evening of 75 props said 71%, won 57%); game picks were on target.
A calibration layer is ready but stays off: on the real picks, nothing it tried beat the raw chances.
NFL and college game picks now save the market's chance, so they will count in units and ROI.

Design system v2: one set of tokens (type scale, 4 px spacing, nested corners, depth, motion, tabular figures, hit and miss colours checked for colour blindness and contrast in all six themes).
One kit for every research screen: card, chip, hit-rate chip and strip, stat bar, game-log chart with a line slider and a table view, table, skeleton, and one empty / slow / failed state.
New admin-only #/styleguide shows every token and component in any theme. No page changes yet; the hero screens adopt the kit in the next PRs.

On wide screens, the Soccer page no longer collapses when one league's scores are late: the games stay in their own
column and the "scores delayed" line sits across the top.

The site now always opens on the newest version, even when the server is slow to wake up. If an update lands while
it is open, a small "New version ready" notice offers a Refresh.

Every update now has a version number, shown at the bottom of the page (for example "FloodLight v1.1 · Dec 8"), and
any earlier version can be brought back with one command. The page footer with the plans and policy links shows again.

Also: Design Step 0: benchmark and gap list.

Pull requests: [#97](https://github.com/eisensteinerez/floodlight/pull/97), [#98](https://github.com/eisensteinerez/floodlight/pull/98), [#100](https://github.com/eisensteinerez/floodlight/pull/100), [#99](https://github.com/eisensteinerez/floodlight/pull/99), [#101](https://github.com/eisensteinerez/floodlight/pull/101), [#102](https://github.com/eisensteinerez/floodlight/pull/102)

Before: [soccer-wide-before-1512.png](docs/releases/v1.1/soccer-wide-before-1512.png)

After: [soccer-wide-after-1512.png](docs/releases/v1.1/soccer-wide-after-1512.png), [soccer-wide-after-390.png](docs/releases/v1.1/soccer-wide-after-390.png), [styleguide-after-1280.png](docs/releases/v1.1/styleguide-after-1280.png), [styleguide-after-390.png](docs/releases/v1.1/styleguide-after-390.png)

## v1.0 · 8 December 2026

The known-good baseline: the site as it was on the morning of 8 December 2026, before versioning started (pull
requests up to #96). Every later version is listed above this one.

