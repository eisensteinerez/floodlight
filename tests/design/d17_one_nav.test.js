// New queue, item 2: one nav everywhere. The top bar shows the same sections on every page (Home, Live, Lab,
// Predictions, Parlays and the Sports menu); before, the Sports menu showed on some pages only (#/record had it, the
// sport pages and Home didn't). The menu opens, lists every sport and takes you there. Checked at 1440 and 900.
// Run: node tests/design/d17_one_nav.test.js
const assert = require('assert');
const { boot, t, done } = require('../ui_dec8/harness');

const open = (B, w, hash) => B.page(w, hash, { role: 'member', before: async ctx => ctx.addInitScript(() => localStorage.setItem('floodlight-theme', 'floodlight')) });
const NAV = () => [...document.querySelectorAll('#tbNav .tbn')].filter(b => b.getClientRects().length && getComputedStyle(b).visibility !== 'hidden').map(b => b.textContent.replace(/\d+/g, '').trim());
const PAGES = ['#/', '#/basketball', '#/soccer', '#/live', '#/lab', '#/predictions', '#/history', '#/record', '#/parlays', '#/pricing', '#/legal/terms', '#/settings'];
const WANT = ['Home', 'Live', 'Lab', 'Predictions', 'Parlays', 'Sports'];

(async () => {
  const B = await boot();
  for (const w of [1440, 900]) {
    await t(`${w}: the same nav on every page, nothing clipped`, async () => {
      const bad = [];
      for (const h of PAGES) {
        const p = await open(B, w, h); await p.waitForTimeout(900);
        const nav = await p.evaluate(NAV);
        if (JSON.stringify(nav) !== JSON.stringify(WANT)) bad.push(`${h}: ${nav.join(', ')}`);
        const over = await p.evaluate(() => { const r = document.querySelector('.top-in').getBoundingClientRect(); return [...document.querySelectorAll('.top-in > *')].filter(e => e.getClientRects().length).some(e => { const b = e.getBoundingClientRect(); return b.right > r.right + 1 || b.left < r.left - 1 }) || document.documentElement.scrollWidth > innerWidth });
        if (over) bad.push(`${h}: the bar overflows`);
        await p.context().close();
      }
      assert.deepStrictEqual(bad, []);
    });
  }
  await t('the Sports menu opens on a sport page and goes to the sport', async () => {
    const p = await open(B, 1440, '#/basketball'); await p.waitForTimeout(900);
    await p.click('#tbSpBtn'); await p.waitForSelector('#tbSpPop:not([hidden])');
    assert.ok((await p.$$('#tbSpPop .tbs')).length >= 8);
    await p.click('#tbSpPop .tbs[data-k="hockey"]'); await p.waitForTimeout(900);
    assert.strictEqual(await p.evaluate(() => S.sport), 'hockey');
    assert.ok(await p.evaluate(() => document.getElementById('tbSpBtn').classList.contains('on')), 'Sports is marked on a sport page');
    await p.context().close();
  });
  await done(B);
})();
