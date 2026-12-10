// Main queue, Dec 9, item 4: the Prop Board (#/lab/props) never shows 0 lines while we hold stored lines. The board read
// answers once with three open NBA lines, then every read fails (502). A forced re-read on the open page, and a fresh
// visit in the same browser, must both still list the three lines, with the time of the last good reading.
// Run: node tests/ui_dec8/s11_prop_board_last_good.test.js
const assert = require('assert');
const { boot, t, done } = require('./harness');
const NOW = Date.UTC(2026, 11, 9, 18, 0), H = 36e5;
const gl = vals => vals.map((v, i) => [v, i % 2, 34, 'Team B', 'BBB', new Date(NOW - (i + 1) * 2 * 24 * H).toISOString().slice(0, 10)]);
const PTS = [31, 28, 22, 30, 27, 33, 24, 29, 26, 35, 30, 28, 27, 31, 22, 25, 29, 30, 21, 34];
const prop = (player, line) => ({ player, team: 'AAA', teamName: 'Team A', opp: 'BBB', oppName: 'Team B', k: 'pts', label: 'Points', line, side: 'over', n: PTS.length,
  books: ['draftkings'], offers: [{ book: 'draftkings', line, pOver: .5 }], games: gl(PTS), mid: 'mk_' + player.replace(/\W/g, ''), eventId: '401', status: 'open',
  verifiedAt: Math.round((NOW - 120e3) / 1000), firstSeen: Math.round((NOW - H) / 1000), start: new Date(NOW + 3 * H).toISOString(), matchup: 'schedule', home: true });
const BOARD = { sport: 'nba', verified: true, removed: [], checked: 3, at: Math.round(NOW / 1000) - 60, rows: [prop('Player One', 24.5), prop('Player Two', 30.5), prop('Player Three', 26.5)] };

(async () => {
  const B = await boot();
  for (const w of [1440, 390]) {
    await t(`${w}: after one good read, failed reads keep the three lines on the Prop Board, on the page and on the next visit`, async () => {
      let good = 1;
      const p = await B.page(w, '#/lab/props', { clock: NOW, before: async ctx => {
        await ctx.route(/\/api\/lab\/board\?sport=/, r => {
          const nba = /sport=nba\b/.test(r.request().url());
          if (nba && good-- > 0) return r.fulfill({ contentType: 'application/json', body: JSON.stringify(BOARD) });
          if (nba) return r.fulfill({ status: 502, contentType: 'application/json', body: JSON.stringify({ error: 'upstream' }) });
          return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ sport: 'x', verified: true, rows: [], removed: [], checked: 0, at: Math.round(NOW / 1000) }) });
        });
      } });
      const names = () => p.evaluate(() => [...document.querySelectorAll('#pbB tr:not(.pb-sk):not(.pb-pad)')].map(r => r.innerText).join(' | '));
      await p.waitForFunction(() => document.querySelectorAll('#pbB tr:not(.pb-sk):not(.pb-pad)').length >= 3, null, { timeout: 15000 });
      // a forced re-read that fails
      await p.evaluate(() => window.flMarkets.list({ force: true }));
      await p.waitForTimeout(1500);
      const after = await names();
      for (const n of ['Player One', 'Player Two', 'Player Three']) assert.ok(after.includes(n), `${n} gone after a failed re-read: ${after}`);
      // the next visit: every read fails, the lines kept in this browser show at once
      await p.reload(); await p.waitForTimeout(4000);
      const next = await names();
      for (const n of ['Player One', 'Player Two', 'Player Three']) assert.ok(next.includes(n), `${n} missing on the next visit with every read failing: ${next}`);
      const body = await p.evaluate(() => document.querySelector('#pg-lab, main')?.innerText || '');
      assert.ok(!/\b0 (open )?lines\b/i.test(body), 'the page says 0 lines: ' + body.match(/[^\n]*\b0 (open )?lines[^\n]*/i)?.[0]);
      assert.strictEqual(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      await p.context().close();
    });
  }
  await done(B);
})();
