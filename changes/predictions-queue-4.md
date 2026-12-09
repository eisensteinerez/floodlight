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
