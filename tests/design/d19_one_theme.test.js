// Erez, Dec 9: Stadium Gold is the one theme. Everyone sees it, a saved older choice included; Settings shows it with
// no picker or preview, the menu has no theme switch, the profile no theme stars. The other themes stay in the code
// behind a flag (localStorage fl.allThemes = '1'), which brings the picker back.
// Run: node tests/design/d19_one_theme.test.js
const assert = require('assert');
const { boot, t, done } = require('../ui_dec8/harness');

const open = (B, w, hash, init, arg = null) => B.page(w, hash, { role: 'member', before: async ctx => ctx.addInitScript(init || (() => {}), arg) });

(async () => {
  const B = await boot();
  for (const saved of [null, 'night-match', 'floodlight', 'chrono']) {
    await t(`a device that had ${saved || 'no theme'} saved opens in Stadium Gold`, async () => {
      const p = await open(B, 1440, '#/', s => { if (s) { localStorage.setItem('floodlight-theme', s); localStorage.setItem('fl.themeV', '2') } }, saved);
      const r = await p.evaluate(() => [document.documentElement.dataset.theme, localStorage.getItem('floodlight-theme') || '', Object.keys(FL_THEMES), document.querySelector('meta[name="theme-color"]').content]);
      await p.context().close();
      assert.strictEqual(r[0], 'stadium-gold'); if (saved) assert.strictEqual(r[1], 'stadium-gold', 'the saved choice moves over');
      assert.deepStrictEqual(r[2], ['stadium-gold']); assert.strictEqual(r[3], '#080A0F');   // the Stadium Gold page colour (Dec 12 redesign)
    });
  }
  for (const w of [1440, 390]) {
    await t(`${w}: Settings shows Stadium Gold with no picker or preview; text size and brightness stay`, async () => {
      const p = await open(B, w, '#/settings/appearance', () => localStorage.setItem('floodlight-theme', 'aurora-glass'));
      await p.waitForSelector('.st-one', { timeout: 8000 });
      const r = await p.evaluate(() => ({ pick: document.querySelectorAll('[data-theme-pick]').length, pv: document.querySelector('.pv-card')?.hidden, name: document.querySelector('.st-one .st-tn')?.textContent,
        size: !!document.getElementById('stSize'), bright: document.querySelectorAll('[data-bright-pick]').length, wide: document.documentElement.scrollWidth <= innerWidth }));
      await p.context().close();
      assert.strictEqual(r.pick, 0, 'no theme to choose'); assert.strictEqual(r.pv, true, 'no live preview'); assert.strictEqual(r.name, 'Stadium Gold');
      assert.ok(r.size && r.bright === 3); assert.ok(r.wide, 'no sideways scroll');
    });
  }
  await t('the menu has no theme switch and the profile no theme stars', async () => {
    const p = await open(B, 1440, '#/');
    const r = await p.evaluate(() => ({ one: window.flTheme.one, list: window.flTheme.list.map(x => x[0]) }));
    assert.strictEqual(r.one, true); assert.deepStrictEqual(r.list, ['stadium-gold']);
    await p.evaluate(() => document.querySelector('.top [aria-haspopup="menu"], #flmBtn, .flm-btn')?.click()); await p.waitForTimeout(400);
    assert.strictEqual(await p.evaluate(() => document.querySelectorAll('[data-arg="theme"][role="menuitem"], [data-theme-use]').length), 0);
    await p.context().close();
  });
  await t('the flag brings every theme and the picker back, for design work', async () => {
    const p = await open(B, 1440, '#/settings/appearance', () => { localStorage.setItem('fl.allThemes', '1'); localStorage.setItem('fl.themeV', '3'); localStorage.setItem('floodlight-theme', 'chrono') });
    await p.waitForSelector('[data-theme-pick]', { timeout: 8000 });
    const r = await p.evaluate(() => ({ theme: document.documentElement.dataset.theme, n: document.querySelectorAll('.st-themes [data-theme-pick]').length }));
    await p.context().close();
    assert.strictEqual(r.theme, 'chrono'); assert.strictEqual(r.n, 7);
  });
  done(B);
})();
