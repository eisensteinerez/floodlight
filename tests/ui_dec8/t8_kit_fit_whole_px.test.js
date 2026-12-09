// The 12 px floor (PR 234's CI check, Dec 9): a card chart a fraction of a pixel wider than its box was scaled down, so
// its 12 px labels were drawn at 11.98 px. kit.js fits a card chart to whole pixels, rounded down.
// Run: node tests/ui_dec8/t8_kit_fit_whole_px.test.js
const { boot, t, done } = require('./harness');
const assert = require('assert');
(async () => { const B = await boot();
  await t('a card chart a fraction wider than its box is drawn again at whole pixels: labels at 12 px', async () => {
    const p = await B.page(1440, '#/lab');
    const r = await p.evaluate(async () => {
      const box = document.createElement('div'); box.style.cssText = 'width:239.6px;position:fixed;top:0;left:0;z-index:9'; document.body.appendChild(box);
      const games = Array.from({ length: 10 }, (_, i) => ({ v: 3 + (i % 4), opp: 'Team ' + i, oppAbbr: 'T' + i, date: '2026-12-0' + (i % 9 + 1) }));
      box.innerHTML = window.flKit.bars({ games, line: 4.5, side: 'over', stat: 'Points', n: 10, w: 240, values: true });
      await new Promise(r => setTimeout(r, 400));
      const ts = [...box.querySelectorAll('svg text')]; return ts.map(e => parseFloat(getComputedStyle(e).fontSize) * Math.hypot(e.getScreenCTM().a, e.getScreenCTM().b));
    });
    assert.ok(r.length, 'labels'); assert.ok(Math.min(...r) >= 11.99, 'min ' + Math.min(...r));
    await p.context().close() });
  await done(B) })();
