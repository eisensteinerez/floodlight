// Live review 12:50 ET, item 3 (Dec 8): after a full player page, the Soccer tab in the sports row was hidden and could not
// be clicked until a reload. The row is left out while a player profile is showing (shell.js data-chrome="bare"), and
// that test only asked whether a player was the last thing opened, not whether it was still on screen: a player left
// behind Home, or behind another view, kept the row hidden. Now the row comes back as soon as no profile is showing.
// Run: node tests/ui_dec8/q3_nav_restore.test.js
const assert = require('assert');
const { boot, t, done } = require('./harness');
// the Soccer chip is on screen and a click there lands on it (nothing covering it)
const chip = p => p.evaluate(() => {
  const b = document.querySelector('#tbSports .tbs[data-k="soccer"]'); if (!b) return { shown: false, hit: false };
  const r = b.getBoundingClientRect(), top = r.width ? document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) : null;
  return { shown: r.width > 0 && r.height > 0, hit: !!top && (top === b || b.contains(top)), chrome: document.documentElement.dataset.chrome };
});
const goSoccer = async p => { await p.locator('#tbSports .tbs[data-k="soccer"]').click({ timeout: 3000 }); await p.waitForTimeout(700); return p.evaluate(() => S.sport) };

(async () => {
  const B = await boot();
  for (const w of [1280, 390]) {
    await t(`${w} a player opened from Home and left behind it: the Soccer tab stays visible and works`, async () => {
      // Home with Soccer remembered; a basketball player opened from there (search, a Top plays card) never shows over Home
      const p = await B.page(w, '', { sport: 'soccer' });
      await p.evaluate(() => openBbPlayer('1966', 'nba')); await p.waitForTimeout(1200);
      const c = await chip(p); assert.deepStrictEqual({ shown: c.shown, hit: c.hit }, { shown: true, hit: true }, JSON.stringify(c));
      assert.strictEqual(await goSoccer(p), 'soccer');
      assert.deepStrictEqual(p.errors, []); await p.context().close();
    });
    await t(`${w} full player page opened and closed: the Soccer tab is back and works`, async () => {
      const p = await B.page(w, '#/basketball', { sport: 'basketball' });
      await p.evaluate(() => openBbPlayer('1966', 'nba')); await p.waitForTimeout(1200);
      await p.evaluate(() => [...document.querySelectorAll('[data-act="expand"]')].find(b => b.offsetParent)?.click()); await p.waitForTimeout(500);
      assert.strictEqual((await chip(p)).shown, false, 'the row steps aside while the profile shows');
      await p.evaluate(() => [...document.querySelectorAll('#closeBtn')].find(b => b.offsetParent)?.click()); await p.waitForTimeout(600);
      const c = await chip(p); assert.deepStrictEqual({ shown: c.shown, hit: c.hit }, { shown: true, hit: true }, JSON.stringify(c));
      assert.strictEqual(await goSoccer(p), 'soccer');
      assert.deepStrictEqual(p.errors, []); await p.context().close();
    });
  }
  await done(B);
})();
