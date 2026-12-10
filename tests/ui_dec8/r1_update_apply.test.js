// Live review 2:25 ET, item 1: after a deploy the open page showed "New version ready" but kept running the old build
// until Refresh was pressed, so a merged change (PR 111's match centre) looked missing. Now the page moves to the new
// build by itself at a safe moment: on the next change of page, or at once in a background tab, never mid-typing.
// node tests/ui_dec8/r1_update_apply.test.js
const assert = require('assert'), { boot, t, done } = require('./harness');
(async () => {
  const B = await boot();
  const mark = p => p.evaluate(() => { window.__oldBuild = 1 });
  const old = p => p.evaluate(() => window.__oldBuild === 1);
  // live review of v1.140, item 4: the worker re-checking on a page that already runs its build shows no notice
  await t('a worker update for the build the page already runs shows no notice and does not reload', async () => {
    const p = await B.page(1280, '#/home');
    await mark(p);
    const r = await p.evaluate(() => { document.documentElement.dataset.build = 'abc123'; window.flApp.updated('abc123'); return !!document.getElementById('updToast') });
    assert.ok(!r, 'the notice flashed for the build already running');
    await p.evaluate(() => { location.hash = '#/live' }); await p.waitForTimeout(600);
    assert.ok(await old(p), 'it reloaded although nothing changed');
    await p.evaluate(() => window.flApp.updated('def456')); await p.waitForSelector('#updToast', { timeout: 3000 });
    await p.context().close();
  });
  for (const w of [1280, 390]) {
    await t(`${w}px: a new version on a visible page shows the notice, then loads on the next change of page`, async () => {
      const p = await B.page(w, '#/home');
      await mark(p);
      await p.evaluate(() => window.flApp.updated());
      await p.waitForSelector('#updToast', { timeout: 3000 });
      assert.match(await p.textContent('#updToast'), /New version ready/);
      const box = await p.locator('#updToast [data-act="reload"]').boundingBox(); assert.ok(box.height >= 44, `Refresh is ${box.height}px tall`);
      assert.ok(await old(p), 'it reloaded at once while someone was looking');
      await Promise.all([p.waitForEvent('load', { timeout: 8000 }), p.evaluate(() => { location.hash = '#/live' })]);
      assert.ok(!(await old(p)), 'still the old build after a change of page');
      assert.match(p.url(), /#\/live$/, 'the new build did not open on the page that was asked for');
      await p.context().close();
    });
  }
  await t('a background tab moves to the new build at once', async () => {
    const p = await B.page(1280, '#/home');
    await mark(p);
    await Promise.all([p.waitForEvent('load', { timeout: 8000 }), p.evaluate(() => { Object.defineProperty(document, 'visibilityState', { get: () => 'hidden', configurable: true }); window.flApp.updated() })]);
    assert.ok(!(await old(p)), 'the hidden tab kept the old build');
    await p.context().close();
  });
  await t('it never reloads while someone is typing', async () => {
    const p = await B.page(1280, '#/home');
    await mark(p);
    await p.evaluate(() => { const i = document.createElement('input'); i.id = 'tmpType'; document.body.appendChild(i); i.focus(); i.value = 'half a search'; window.flApp.updated() });
    await p.evaluate(() => { location.hash = '#/live' }); await p.waitForTimeout(1500);
    assert.ok(await old(p), 'the page reloaded and lost what was being typed');
    await p.context().close();
  });
  done(B);
})();
