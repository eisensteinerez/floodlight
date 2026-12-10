// Supervisor review of v1.140 (Dec 9): Home took about 6 s in the evening. The scoreboard waited for every feed together,
// and /api/box/cards (boxing nights, thesportsdb) took 9 s on a cold server. The boxing nights now join when they
// answer; the games draw as soon as the scoreboards do. node tests/ui_dec8/u15_home_box_no_wait.test.js
const assert = require('assert'), { boot, t, done } = require('./harness');
(async () => {
  const B = await boot();
  await t('a slow /api/box/cards does not hold the Home scoreboard', async () => {
    let t0 = 0, at = 0;
    const p = await B.page(1280, '#/home', { before: async ctx => {
      await ctx.route('**/api/box/cards', r => setTimeout(() => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ events: [], partial: false }) }).catch(() => {}), 9000));
      await ctx.addInitScript(() => { const t0 = performance.now(); const w = () => { if (window.flHub?.games?.().length) window.__gamesAt = performance.now() - t0; else setTimeout(w, 50) }; w() }) } });
    at = await p.evaluate(() => window.__gamesAt);
    assert.ok(at != null, 'no games at all');
    assert.ok(at < 5000, `the scoreboard drew after ${Math.round(at)} ms, so it waited for the 9 s boxing read`);
    await p.context().close();
  });
  done(B);
})();
