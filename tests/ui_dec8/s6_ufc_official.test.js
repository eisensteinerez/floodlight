// Live review 5:40 ET (Dec 8): there was no ufc.com link on the UFC page. The page header now has "Official site", which
// opens ufc.com in a new tab, says so to screen readers, and fits on one row without pushing the page sideways.
// Run: node tests/ui_dec8/s6_ufc_official.test.js
const assert = require('assert');
const { boot, t, done } = require('./harness');

(async () => {
  const B = await boot();
  for (const w of [1280, 390]) {
    await t(`${w}: the UFC header links to ufc.com`, async () => {
      const p = await B.page(w, '#/ufc', { sport: 'ufc' });
      await p.waitForSelector('#ufc .livebar .ufc-site', { timeout: 10000 });
      const a = await p.evaluate(() => { const a = document.querySelector('#ufc .livebar .ufc-site'), r = a.getBoundingClientRect();
        return { href: a.href, target: a.target, rel: a.rel, name: a.textContent.replace(/\s+/g, ' ').trim(), h: r.height, right: r.right, inFooter: !!document.querySelector('footer a[href*="ufc.com"]') } });
      assert.strictEqual(a.href, 'https://www.ufc.com/'); assert.strictEqual(a.target, '_blank'); assert.match(a.rel, /noopener/);
      assert.strictEqual(a.name, 'Official site (ufc.com, opens in a new tab)');
      if (w < 820) assert.ok(a.h >= 44, `link ${a.h}px tall on a phone`);
      assert.ok(a.right <= w, 'the link runs off the screen');
      assert.strictEqual(a.inFooter, false, 'the link belongs in the UFC header, not the footer');
      assert.strictEqual(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      assert.deepStrictEqual(p.errors, []); await p.context().close();
    });
  }
  await done(B);
})();
