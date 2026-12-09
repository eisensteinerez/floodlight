// Live review Dec 9 (5:40 AM), item 2: on a Render cold start the first load sat on "taking longer than usual". The
// service worker now shows the kept page while the server wakes (tests/sw_update.test.js) and tells the page when the
// server answers. This is the page's half: unchanged, it wakes the resting sources and reads every page's data once;
// changed (a deploy, signing in or out), it loads again. Run: node tests/ui_dec8/t5_server_wakes.test.js
const assert = require('assert');
const { boot, t, done } = require('./harness');

(async () => {
  const B = await boot();
  for (const w of [1440, 390]) {
    await t(`${w}: the server woke and the page is the same: data is read once more, no reload`, async () => {
      const p = await B.page(w, '');
      await p.waitForFunction(() => window.flApp?.awake && window.flSchedule?.list().length > 0, null, { timeout: 10000 });
      await p.waitForTimeout(1500);
      const before = await p.evaluate(() => { window.__mark = 1; window.__woke = 0; document.addEventListener('fl:awake', () => window.__woke++);
        return Object.fromEntries(window.flSchedule.list().map(x => [x.name, x.runs])) });
      await p.evaluate(() => window.flApp.awake(false)); await p.waitForTimeout(500);
      const after = await p.evaluate(() => ({ runs: Object.fromEntries(window.flSchedule.list().map(x => [x.name, x.runs])), mark: window.__mark, woke: window.__woke }));
      assert.strictEqual(after.mark, 1, 'the page reloaded'); assert.strictEqual(after.woke, 1);
      const ran = Object.keys(before).filter(k => after.runs[k] > before[k]);
      assert.ok(ran.includes('home:poll'), 'Home did not read its data again: ' + JSON.stringify({ before, after: after.runs }));
      assert.deepStrictEqual(p.errors, []); await p.context().close();
    });
  }
  await t('the server woke with a different page: it loads again, at the same address', async () => {
    const p = await B.page(390, '#/basketball');
    await p.waitForFunction(() => !!window.flApp?.awake, null, { timeout: 10000 });
    await p.evaluate(() => { window.__mark = 1 });
    await Promise.all([p.waitForEvent('load'), p.evaluate(() => window.flApp.awake(true))]);
    assert.strictEqual(await p.evaluate(() => [window.__mark, location.hash].join('|')), '|#/basketball');
    await p.context().close();
  });
  await done(B);
})();
