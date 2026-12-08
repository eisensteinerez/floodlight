// Live review 2:25 ET, item 2: "Admin mode Off" showed to a signed-out visitor. Admin mode must exist only for a
// signed-in admin or owner: not for a signed-out visitor (even one whose browser remembers Admin mode from an earlier
// admin session), not for a member, and not after an admin signs out.
// node tests/ui_dec8/r2_admin_signed_out.test.js
const assert = require('assert'), { boot, t, done } = require('./harness');
const anywhere = p => p.evaluate(() => [...document.querySelectorAll('body *')].filter(e => e.getClientRects().length && /Admin mode/.test(e.textContent) && !e.children.length).map(e => e.outerHTML.slice(0, 90)));
(async () => {
  const B = await boot();
  for (const w of [1280, 390]) for (const kept of ['1', '0']) await t(`${w}px signed out, Admin mode remembered as ${kept === '1' ? 'on' : 'off'}: no Admin mode anywhere, menu included`, async () => {
    const p = await B.page(w, '#/home', { before: ctx => ctx.addInitScript(k => localStorage.setItem('fl.adminMode', k), kept) });
    assert.deepStrictEqual(await anywhere(p), [], 'Admin mode on the page');
    await p.click('#flDots'); await p.waitForTimeout(300);
    assert.strictEqual(await p.locator('#flMenu [data-own]').count(), 0, 'an owner item in the menu');
    assert.deepStrictEqual(await anywhere(p), [], 'Admin mode in the open menu');
    assert.ok(!(await p.evaluate(() => document.documentElement.classList.contains('own-on'))), 'the page is marked as in Admin mode');
    await p.context().close();
  });
  await t('an admin who signs out loses Admin mode at once, without a reload', async () => {
    let signedIn = true;
    const p = await B.page(1280, '#/home', { before: async ctx => {
      await ctx.addInitScript(() => localStorage.setItem('fl.adminMode', '1'));
      await ctx.route('**/api/me', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ user: signedIn ? { username: 'a', display: 'A', role: 'admin', status: 'active', prefs: {} } : null }) }));
      await ctx.route('**/api/auth/logout', r => { signedIn = false; return r.fulfill({ contentType: 'application/json', body: '{"ok":true}' }) });
    } });
    await p.click('#flDots'); await p.waitForTimeout(300);
    assert.strictEqual(await p.locator('#flMenu [data-own="mode"]').count(), 1, 'the admin has no switch');
    await p.evaluate(() => document.querySelector('#flMenu [data-act="logout"]').click()); await p.waitForTimeout(1200);
    if (await p.locator('#flMenu').isVisible().catch(() => false)) await p.keyboard.press('Escape');
    assert.deepStrictEqual(await anywhere(p), [], 'Admin mode on the page after signing out');
    await p.click('#flDots'); await p.waitForTimeout(300);
    assert.strictEqual(await p.locator('#flMenu [data-own]').count(), 0, 'an owner item in the menu after signing out');
    assert.ok(!(await p.evaluate(() => document.documentElement.classList.contains('own-on'))), 'still marked as in Admin mode');
    await p.context().close();
  });
  for (const w of [1280, 390]) await t(`${w}px: an admin whose session ended elsewhere loses Admin mode on coming back to the tab`, async () => {
    let signedIn = true;
    const p = await B.page(w, '#/home', { before: async ctx => {
      await ctx.addInitScript(() => localStorage.setItem('fl.adminMode', '1'));
      await ctx.route('**/api/me', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ user: signedIn ? { username: 'a', display: 'A', role: 'admin', status: 'active', prefs: {} } : null }) }));
    } });
    assert.ok(await p.evaluate(() => document.documentElement.classList.contains('own-on')), 'the admin is not in Admin mode to begin with');
    signedIn = false;   // signed out in another tab, or the session expired
    await p.evaluate(() => { const now = Date.now; Date.now = () => now() + 120000; document.dispatchEvent(new Event('visibilitychange')) });
    await p.waitForTimeout(1200);
    assert.ok(!(await p.evaluate(() => document.documentElement.classList.contains('own-on'))), 'still marked as in Admin mode');
    await p.click('#flDots'); await p.waitForTimeout(300);
    assert.strictEqual(await p.locator('#flMenu [data-own]').count(), 0, 'Admin mode still in the menu of someone no longer signed in');
    assert.deepStrictEqual(p.errors, []);
    await p.context().close();
  });
  done(B);
})();
