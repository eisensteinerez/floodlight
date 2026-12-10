// Live review 2:25 ET, item 1: after a deploy the open page showed "New version ready" but kept running the old build
// until Refresh was pressed, so a merged change (PR 111's match centre) looked missing. Now the page moves to the new
// build by itself at a safe moment: on the next change of page, or at once in a background tab, never mid-typing.
// Supervisor review of v1.140: no "New version ready" notice any more; the move on the next page is enough.
// node tests/ui_dec8/r1_update_apply.test.js
const assert = require('assert'), { boot, t, done } = require('./harness');
(async () => {
  const B = await boot();
  const mark = p => p.evaluate(() => { window.__oldBuild = 1 });
  const old = p => p.evaluate(() => window.__oldBuild === 1);
  for (const w of [1280, 390]) {
    await t(`${w}px: a new version on a visible page shows no notice, then loads on the next change of page`, async () => {
      const p = await B.page(w, '#/home');
      await mark(p);
      await p.evaluate(() => window.flApp.updated());
      await p.waitForSelector('html[data-fl-update]', { state: 'attached', timeout: 3000 });
      await p.waitForTimeout(300);
      assert.strictEqual(await p.locator('#updToast').count(), 0, 'a "New version ready" notice still showed');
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
