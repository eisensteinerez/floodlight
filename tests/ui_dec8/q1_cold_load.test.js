// Live review 12:50 ET, item 1 (Dec 8): a cold first visit showed a blank dark screen until every script had arrived.
// Now index.html paints its own app shell (logo, skeleton header, skeleton cards) before any stylesheet or script,
// the stylesheets no longer block that paint, nothing is revealed unstyled, and the Lab's bundle (Lab, Prop Explorer,
// Lab tools, boards) loads on first use or once the browser is idle. Run: node tests/ui_dec8/q1_cold_load.test.js
const assert = require('assert'), fs = require('fs'), path = require('path');
const { boot, t, done, ROOT } = require('./harness');
async function throttled(p) {   // a slow phone connection: the scripts take seconds, the HTML does not
  const c = await p.context().newCDPSession(p);
  await c.send('Network.enable');
  await c.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 1.6e6 / 8, uploadThroughput: 750e3 / 8 });
}

(async () => {
  const B = await boot();
  const html = fs.readFileSync(path.join(ROOT, 'dist', 'index.html'), 'utf8');

  await t('the built page: shell first, stylesheets do not block, the Lab bundle is not loaded up front', async () => {
    assert.match(html, /<div id="flGate" class="fl-splash">/);
    const links = [...html.matchAll(/<link rel="stylesheet"[^>]*>/g)].map(m => m[0]).filter(l => !/noscript/.test(l));
    assert.ok(links.slice(0, 2).every(l => /media="print"/.test(l) && /data-fl-css/.test(l)), links.join('\n'));
    // the Transfer window joined the lazy bundles in v3 batch 1 (docs/premium-v3.md: it loads on first use)
    assert.match(html, /window\.FL_LAZY=\{"labpage":"\/dist\/labpage\.[0-9a-f]+\.js","predpage":"\/dist\/predpage\.[0-9a-f]+\.js","transfers":"\/dist\/transfers\.[0-9a-f]+\.js"\}/);
    assert.doesNotMatch(html, /<script defer src="\/dist\/predpage\./);
    assert.doesNotMatch(html, /<script defer src="\/dist\/labpage\./);
    assert.doesNotMatch(html, /<script defer src="\/dist\/transfers\./);
  });

  for (const w of [390, 1280]) {
    await t(`${w} on a slow connection the shell paints within a second, then the app replaces it`, async () => {
      const ctx = await B.browser.newContext({ viewport: { width: w, height: w < 900 ? 844 : 800 } });
      await require('../ui_stub').stub(ctx);
      const p = await ctx.newPage(); const errors = []; p.on('pageerror', e => errors.push(e.message));
      await throttled(p);
      const t0 = Date.now(); p.goto(B.base, { waitUntil: 'commit' }).catch(() => {});
      await p.waitForFunction(() => { const g = document.querySelector('#flGate.fl-splash'); return g && g.getBoundingClientRect().height > 200 && /Floodlight/.test(g.innerText) }, null, { timeout: 5000, polling: 50 });
      const shownAt = Date.now() - t0;
      assert.ok(shownAt < 1000, `shell shown after ${shownAt} ms`);
      const early = await p.evaluate(() => ({ gating: document.documentElement.classList.contains('fl-gating'), over: document.documentElement.scrollWidth > innerWidth }));
      assert.deepStrictEqual(early, { gating: true, over: false });
      // the app takes over only once the stylesheets are in: never an unstyled screen
      await p.waitForFunction(() => !document.getElementById('flGate'), null, { timeout: 30000 });
      const after = await p.evaluate(() => ({ gating: document.documentElement.classList.contains('fl-gating'),
        styled: [...document.querySelectorAll('link[data-fl-css]')].every(l => l.media === 'all' && l.sheet), over: document.documentElement.scrollWidth > innerWidth }));
      assert.deepStrictEqual(after, { gating: false, styled: true, over: false });
      assert.deepStrictEqual(errors, []); await ctx.close();
    });
  }

  await t('the Lab bundle is downloaded once the page is in and runs at the first tap, without being asked', async () => {
    const p = await B.page(1280, '');
    await p.waitForFunction(() => !!document.querySelector('link[rel="prefetch"][href*="/dist/labpage."]'), null, { timeout: 10000 });
    assert.strictEqual(await p.evaluate(() => !!window.flBoards), false, 'not run before the reader does anything');
    await p.mouse.move(5, 300); await p.mouse.down(); await p.mouse.up();
    await p.waitForFunction(() => !!window.flBoards && !window.flLab?.open?.stub, null, { timeout: 10000 });
    assert.strictEqual(await p.evaluate(() => document.querySelectorAll('script[src*="/dist/labpage."]').length), 1);
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  for (const w of [1280, 390]) {
    await t(`${w} opening #/lab/explorer cold loads the Lab and shows Prop Explorer`, async () => {
      const p = await B.page(w, '#/lab/explorer');
      await p.waitForFunction(() => window.flPages?.current?.() === 'lab', null, { timeout: 10000 });
      assert.strictEqual(await p.evaluate(() => location.hash.split('?')[0]), '#/lab/explorer');
      assert.deepStrictEqual(p.errors, []); await p.context().close();
    });
  }

  await t('the Lab opened from a button before its code is in still opens', async () => {
    const p = await B.page(1280, '', { before: ctx => ctx.route('**/dist/labpage.*', async r => { await new Promise(res => setTimeout(res, 1500)); r.continue() }) });
    await p.evaluate(() => window.flPages.show('lab'));
    await p.waitForFunction(() => window.flPages?.current?.() === 'lab', null, { timeout: 10000 });
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });
  await done(B);
})();
