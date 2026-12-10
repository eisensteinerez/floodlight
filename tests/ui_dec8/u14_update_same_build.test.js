// Supervisor review of v1.140 (Dec 9): "New version ready" showed on normal loads. A normal load just after a deploy
// installs the new service worker, which announced the build the page already runs, and a restart of the same build
// on Render moved /api/version's file times. Now only a live build different from the one running is a new version,
// and even then nothing pops up: the page marks itself (html[data-fl-update]) and moves on the next change of page.
// Run: node tests/ui_dec8/u14_update_same_build.test.js   (after node tools/build.mjs, so the page carries data-build)
const assert = require('assert'), { boot, t, done } = require('./harness');
(async () => {
  const B = await boot();
  const page = async (version) => B.page(1280, '#/home', { before: ctx => ctx.route('**/api/version', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(version()) })) });
  await t('the service worker announcing the build this page runs: nothing happens', async () => {
    const p = await page(() => ({ v: 1 }));
    const build = await p.evaluate(() => document.documentElement.dataset.build);
    assert.ok(build, 'the page has no data-build (run node tools/build.mjs)');
    await p.evaluate(b => window.flApp.updated(b), build); await p.waitForTimeout(400);
    assert.strictEqual(await p.locator('html[data-fl-update]').count(), 0);
    await p.evaluate(() => window.flApp.updated('ffffffffff'));
    await p.waitForSelector('html[data-fl-update="ffffffffff"]', { state: 'attached', timeout: 3000 });   // a different build: marked, and the move on the next page
    assert.strictEqual(await p.locator('#updToast').count(), 0, 'a notice popped up');
    await p.context().close();
  });
  await t('/api/version moving with the same build (a restart): no mark; a new build: marked, no notice', async () => {
    let v = 1, build = null;
    const p = await page(() => ({ v, build }));
    build = await p.evaluate(() => document.documentElement.dataset.build);
    await p.waitForFunction(() => typeof checkVersion === 'function', null, { timeout: 15000 });
    await p.evaluate(() => checkVersion()); v = 2;
    await p.evaluate(() => checkVersion()); await p.waitForTimeout(400);
    assert.strictEqual(await p.locator('html[data-fl-update]').count(), 0, 'a restart of the same build showed the notice');
    build = 'eeeeeeeeee';
    await p.evaluate(() => checkVersion());
    await p.waitForSelector('html[data-fl-update="eeeeeeeeee"]', { state: 'attached', timeout: 3000 });
    assert.strictEqual(await p.locator('#updToast').count(), 0, 'a notice popped up');
    await p.context().close();
  });
  done(B);
})();
