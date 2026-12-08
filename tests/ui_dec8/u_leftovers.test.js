// U1 leftover (Dec 8): #/members opened by its address by someone who isn't an admin used to leave the previous
// screen up with the address unchanged. Now the page says it is for admins, for a member and for a visitor, and an
// admin still gets Members. Run: node tests/ui_dec8/u_leftovers.test.js
const assert = require('assert');
const { boot, t, done } = require('./harness');
const anon = ctx => ctx.route('**/api/me', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ user: null }) }));
const look = p => p.evaluate(() => ({ hash: location.hash, page: window.flPages?.current?.() || null,
  h1: [...document.querySelectorAll('.flpage:not([hidden]) h1')].map(h => h.textContent.trim()).find(Boolean) || '', over: document.documentElement.scrollWidth > innerWidth }));

(async () => {
  const B = await boot();
  for (const w of [1280, 390]) {
    await t(`${w} a member opening #/members is told the page is for admins`, async () => {
      const p = await B.page(w, '#/members', { role: 'member' }); await p.waitForTimeout(800);
      const r = await look(p);
      assert.deepStrictEqual({ hash: r.hash, page: r.page, h1: r.h1, over: r.over }, { hash: '#/members', page: 'adminonly', h1: 'This page is for admins', over: false }, JSON.stringify(r));
      assert.match(await p.locator('.flpage:not([hidden])').innerText(), /Your account is a member account/);
      assert.deepStrictEqual(p.errors, []); await p.context().close();
    });
    await t(`${w} a visitor opening #/members is told the same, with Sign in`, async () => {
      const p = await B.page(w, '#/members', { before: anon }); await p.waitForTimeout(800);
      const r = await look(p);
      assert.strictEqual(r.page, 'adminonly', JSON.stringify(r)); assert.strictEqual(r.h1, 'This page is for admins');
      assert.ok(await p.locator('.flpage:not([hidden]) [data-shell="profile"]').count() === 1, 'no Sign in button');
      assert.deepStrictEqual(p.errors, []); await p.context().close();
    });
  }
  await t('an admin opening #/members still gets Members', async () => {
    const p = await B.page(1280, '#/members', { role: 'admin' }); await p.waitForTimeout(800);
    assert.strictEqual((await look(p)).page, 'members'); await p.context().close();
  });
  await done(B);
})();
