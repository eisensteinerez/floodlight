// Live review of v1.75 (Dec 9), item 3: Home's "Top plays today" sat on skeletons for several seconds. It asked for
// lines only once the scoreboards had answered (to pick today's leagues), so a slow ESPN held it even with the boards
// warm. Now it asks the main leagues' boards at once, and the scoreboards no longer gate it.
// Run: node tests/ui_dec8/t3_home_plays_no_wait.test.js
const assert = require('assert');
const { boot, t, done } = require('./harness');
const NOW = Date.UTC(2026, 11, 9, 18, 0), H = 36e5;
const gl = vals => vals.map((v, i) => [v, i % 2, 34, 'Team B', 'BBB', new Date(NOW - (i + 1) * 2 * 24 * H).toISOString().slice(0, 10)]);
const PTS = [31, 28, 22, 30, 27, 33, 24, 29, 26, 35, 30, 28, 27, 31, 22, 25, 29, 30, 21, 34];
const prop = (player, line, pOver) => ({ player, team: 'AAA', teamName: 'Team A', opp: 'BBB', oppName: 'Team B', k: 'pts', label: 'Points', line, side: 'over', n: PTS.length,
  books: ['draftkings', 'fanduel'], offers: [{ book: 'draftkings', line, pOver }, { book: 'fanduel', line, pOver }], games: gl(PTS), mid: 'mk_' + player.replace(/\W/g, ''), eventId: '401', status: 'open',
  verifiedAt: Math.round((NOW - 120e3) / 1000), firstSeen: Math.round((NOW - H) / 1000), start: new Date(NOW + 3 * H).toISOString(), matchup: 'schedule', home: true });
const BOARD = { sport: 'nba', verified: true, removed: [], checked: 3, at: Math.round(NOW / 1000) - 60, rows: [prop('Player One', 22.5, .45), prop('Player Two', 24.5, .5), prop('Player Three', 23.5, .48)] };
const never = () => new Promise(() => {});

(async () => {
  const B = await boot();
  for (const w of [1440, 390]) {
    await t(`${w}: with the scoreboards hanging, Top plays asks for lines at once`, async () => {
      const asked = [];
      const p = await B.page(w, '', { clock: NOW, before: async ctx => {
        await ctx.route(/site\.api\.espn\.com\/apis\/site\/v2\/sports\/[^/]+\/[^/]+\/scoreboard/, never);
        await ctx.route(/\/api\/(bb|hk|bsb|tn|fb|ufc)\/day/, never);
        await ctx.route(/\/api\/lab\/board\?sport=/, r => { const u = r.request().url(); asked.push(u.match(/sport=(\w+)/)[1]);
          return r.fulfill({ contentType: 'application/json', body: JSON.stringify(/sport=nba\b/.test(u) ? BOARD : { sport: 'x', verified: true, rows: [], removed: [], checked: 0, at: Math.round(NOW / 1000) }) }) });
      } });
      await p.waitForTimeout(3500);
      assert.ok(asked.includes('nba'), 'no board asked within 3.5 s while the scoreboards hang: ' + asked.join(','));
      await p.waitForTimeout(2500);
      const pl = await p.evaluate(() => document.querySelector('.hm-pl')?.innerText || '');
      assert.ok(/Player (One|Two|Three)/.test(pl), 'Top plays shows no line 6 s in: ' + pl.slice(0, 200));
      assert.strictEqual(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      await p.context().close();
    });
  }
  await done(B);
})();
