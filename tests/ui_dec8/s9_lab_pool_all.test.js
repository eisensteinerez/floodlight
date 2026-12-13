// Regression sweep, Dec 9 (docs/regressions.md). The Lab home's tool tiles asked /api/lab/pool?sport=all for their
// counts while "All sports" was picked. The research pool is per sport, so the server answered 404 on every Lab visit.
// Now a tile shows "Open" for All sports and asks the pool only for one sport.
// Run: node tests/ui_dec8/s9_lab_pool_all.test.js
const assert = require('assert');
const { boot, t, done } = require('./harness');

(async () => {
  const B = await boot();
  for (const [w, h] of [[1440, '#/lab'], [390, '#/lab'], [1440, '#/lab/matchup']]) {
    // fix round: /api/lab/img (the image proxy) is left out of the 404 check: it answers 404 when the upstream logo
    // cannot be reached (the test machine has no outside network), which says nothing about the pool requests
    await t(`${w} ${h}: no request for the pool of "all" sports, and no 404`, async () => {
      const bad = [];
      const p = await B.page(w, h, { before: async ctx => ctx.on('response', r => { const u = r.url();
        if (/\/api\/lab\/pool\?sport=all\b/.test(u) || (/\/api\/lab\//.test(u) && !/\/api\/lab\/img\b/.test(u) && r.status() === 404)) bad.push(r.status() + ' ' + u.replace(/^https?:\/\/[^/]+/, '')) }) });
      await p.waitForTimeout(12000);
      assert.deepStrictEqual(bad, [], bad.join(', '));
      assert.strictEqual(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      await p.context().close();
    });
  }
  await done(B);
})();
