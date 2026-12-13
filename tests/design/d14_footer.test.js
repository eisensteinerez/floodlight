// Erez's list, item 5. The app footer: muted links that underline on hover (not amber underlined defaults), labelled
// columns, and the footer held to the bottom of the window on a short page, with nothing under it.
// v4 (Dec 13, the prototype's footer): the gold brand and the links in one centred row, the legal line under them; the
// column headings stay for screen readers.
// Run: node tests/design/d14_footer.test.js
const assert = require('assert');
const { boot, t, done } = require('../ui_dec8/harness');

const open = (B, w, hash) => B.page(w, hash, { role: 'member', before: async ctx => ctx.addInitScript(() => localStorage.setItem('floodlight-theme', 'floodlight')) });
const FOOT = () => {
  const f = document.querySelector('.fl-foot'), r = f.getBoundingClientRect(), a = f.querySelector('.fl-foot-col a'), s = getComputedStyle(a);
  return { top: r.top + scrollY, bottom: r.bottom + scrollY, doc: document.documentElement.scrollHeight, vh: innerHeight, color: s.color, ink2: (() => { const i = document.createElement('i'); i.style.color = 'var(--text-2)'; f.append(i); const c = getComputedStyle(i).color; i.remove(); return c })(), deco: s.textDecorationLine, minH: parseFloat(s.minHeight),
    heads: [...f.querySelectorAll('.fl-foot-h')].map(h => h.textContent), links: [...f.querySelectorAll('.fl-foot-col a')].map(x => x.textContent),
    row: new Set([f.querySelector('.fl-foot-name'), ...f.querySelectorAll('.fl-foot-col a')].map(x => Math.round(x.getBoundingClientRect().top))).size,
    line: f.querySelector('.fl-foot-line').textContent };
};

(async () => {
  const B = await boot();
  for (const w of [1440, 390]) {
    await t(`${w}: muted links, labelled columns, the disclaimer unchanged`, async () => {
      const p = await open(B, w, '#/basketball'); const f = await p.evaluate(FOOT);
      assert.strictEqual(f.color, f.ink2, 'links use the second ink, not the accent');
      assert.strictEqual(f.deco, 'none', 'no underline until hover');
      assert.ok(f.minH >= 44, '44 px targets');
      assert.deepStrictEqual(f.heads, ['Research', 'Account', 'Policies']);
      for (const l of ['Plans', 'Terms', 'Privacy', 'Refunds', 'Disclaimer', 'Contact', 'All policies']) assert.ok(f.links.includes(l), l);
      assert.strictEqual(f.line, 'Research, not a sportsbook. Past hit rates are not guarantees. 18+ (21+ where required).');
      if (w === 1440) assert.strictEqual(f.row, 1, 'the brand and every link on one row (the prototype)');
      const a = await p.$('.fl-foot-col a'); await a.scrollIntoViewIfNeeded(); await a.hover();
      assert.strictEqual(await a.evaluate(x => getComputedStyle(x).textDecorationLine), 'underline', 'underline on hover');
      await p.context().close();
    });
    await t(`${w}: on a short page the footer sits on the bottom edge`, async () => {
      const p = await open(B, w, '#/legal/contact');
      await p.setViewportSize({ width: w, height: 2600 }); await p.waitForTimeout(400);
      const f = await p.evaluate(FOOT);
      assert.ok(f.top > 1400, `footer pushed down (top ${Math.round(f.top)})`);
      assert.ok(Math.abs(f.bottom - f.vh) <= 1 && f.doc <= f.vh + 1, `footer ends at the window's bottom edge (bottom ${Math.round(f.bottom)}, window ${f.vh}, page ${f.doc})`);
      await p.context().close();
    });
    await t(`${w}: on a long page nothing sits under the footer`, async () => {
      const p = await open(B, w, '#/pricing'); const f = await p.evaluate(FOOT);
      assert.ok(Math.abs(f.bottom - f.doc) <= 1, `footer is the end of the page (bottom ${Math.round(f.bottom)}, page ${f.doc})`);
      await p.context().close();
    });
  }
  await t('a footer link opens its page', async () => {
    const p = await open(B, 1440, '#/basketball');
    const a = await p.$('.fl-foot-col a[data-page="history"]'); await a.scrollIntoViewIfNeeded(); await a.click(); await p.waitForTimeout(800);
    assert.match(await p.evaluate(() => location.hash), /^#\/history/);
    await p.context().close();
  });
  await done(B);
})();
