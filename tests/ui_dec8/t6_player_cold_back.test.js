// Live review Dec 9 (5:40 AM), Lab item 6, routes half: a player's address opened in a new tab (#/player/nba/…) had no
// entry before it, so Back left the site. Now the sport's page goes first in history: Back and Close land on it.
// Run: node tests/ui_dec8/t6_player_cold_back.test.js
const assert = require('assert');
const { boot, t, done } = require('./harness');
const ADDR = '#/player/nba/lebron-james-1966';
const open = async (B, w) => {
  const p = await B.page(w, ADDR);
  await p.waitForFunction(() => (window.S?.stack || []).some(v => v.type === 'bbplayer'), null, { timeout: 15000 });
  await p.waitForTimeout(600);
  return p;
};
(async () => {
  const B = await boot();
  for (const w of [1440, 390]) {
    await t(`${w}: Back from a player opened cold lands on Basketball, on the site`, async () => {
      const p = await open(B, w);
      assert.strictEqual(await p.evaluate(() => location.hash), ADDR);
      await p.goBack(); await p.waitForTimeout(800);
      const s = await p.evaluate(() => ({ h: location.hash, open: (window.S?.stack || []).length, host: location.host }));
      assert.deepStrictEqual({ h: s.h, open: s.open }, { h: '#/basketball', open: 0 });
      assert.deepStrictEqual(p.errors, []); await p.context().close();
    });
    await t(`${w}: Close on a player opened cold lands on Basketball`, async () => {
      const p = await open(B, w);
      await p.evaluate(() => closeSheet()); await p.waitForTimeout(800);
      assert.deepStrictEqual(await p.evaluate(() => ({ h: location.hash, open: (window.S?.stack || []).length })), { h: '#/basketball', open: 0 });
      assert.deepStrictEqual(p.errors, []); await p.context().close();
    });
  }
  await done(B);
})();
