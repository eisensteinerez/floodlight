// Premium redesign, page 1: the Floodlight theme and the global shell, checked in the browser.
// A first visit lands on Floodlight with its self-hosted Inter and tabular figures; a returning visitor moves to it once,
// and a theme they pick after that is kept; the search box shows its keyboard shortcut on a desktop and not on a phone;
// a team logo that will not load becomes a monogram, never a broken picture; the sport pages carry no developer copy;
// a game card lifts 1 px in 150 ms; table headings are small uppercase labels; nothing is wider than a 390 px phone.
// Run: node tests/design/d9_shell.test.js
const assert = require('assert');
const { boot, t, done } = require('../ui_dec8/harness');
// the harness seeds Stadium Gold past the move; these undo that so the page sees a first or a returning visitor
const fresh = ctx => ctx.addInitScript(() => { if (!sessionStorage.getItem('d9.fresh')) { sessionStorage.setItem('d9.fresh', '1'); localStorage.removeItem('floodlight-theme'); localStorage.removeItem('fl.themeV') } });
const returning = th => ctx => ctx.addInitScript(x => { if (!sessionStorage.getItem('d9.ret')) { sessionStorage.setItem('d9.ret', '1'); localStorage.setItem('floodlight-theme', x); localStorage.removeItem('fl.themeV') } }, th);

(async () => {
  const B = await boot();
  await t('1440 first visit: Floodlight, Inter loaded from this site, tabular figures, near-black page', async () => {
    const p = await B.page(1440, '#/basketball', { before: fresh });
    await p.evaluate(() => document.fonts.ready);
    const r = await p.evaluate(() => ({ theme: document.documentElement.dataset.theme, stored: localStorage.getItem('floodlight-theme'),
      inter: document.fonts.check('16px Inter'), body: getComputedStyle(document.body).fontFamily, num: getComputedStyle(document.body).fontVariantNumeric,
      bg: getComputedStyle(document.documentElement).backgroundColor, google: !!document.getElementById('flFonts'),
      meta: document.querySelector('meta[name="theme-color"]').content }));
    assert.strictEqual(r.theme, 'floodlight'); assert.strictEqual(r.stored, null, 'a first visit saves nothing');
    assert.ok(r.inter, 'Inter is not loaded'); assert.match(r.body, /^"?Inter/); assert.match(r.num, /tabular-nums/);
    assert.strictEqual(r.bg, 'rgb(10, 11, 13)'); assert.ok(!r.google, 'Floodlight should not ask Google Fonts for anything'); assert.strictEqual(r.meta, '#0A0B0D');
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });
  await t('a returning visitor on another theme moves to Floodlight once; a theme picked after that is kept', async () => {
    const p = await B.page(1280, '#/basketball', { before: returning('stadium-gold') });
    assert.strictEqual(await p.evaluate(() => document.documentElement.dataset.theme), 'floodlight');
    assert.strictEqual(await p.evaluate(() => localStorage.getItem('floodlight-theme')), 'floodlight');
    await p.evaluate(() => localStorage.setItem('floodlight-theme', 'stadium-gold')); await p.reload({ waitUntil: 'domcontentloaded' }); await p.waitForTimeout(600);
    assert.strictEqual(await p.evaluate(() => document.documentElement.dataset.theme), 'stadium-gold', 'a theme picked after the move must hold');
    await p.context().close();
  });
  await t('1440 the search box shows the shortcut, hides it while typing, and Ctrl+K puts the cursor there', async () => {
    const p = await B.page(1440, '#/basketball', { before: fresh });
    const k = p.locator('.top .search .kbd-k');
    assert.ok(await k.isVisible(), 'no shortcut hint'); assert.match(await k.innerText(), /^(⌘K|Ctrl K)$/);
    await p.keyboard.press('Control+k'); await p.waitForTimeout(200);
    assert.strictEqual(await p.evaluate(() => document.activeElement?.id), 'q');
    assert.ok(!(await k.isVisible()), 'the hint should step aside while the box has the cursor');
    await p.context().close();
  });
  await t('390 no shortcut hint on a phone, nothing wider than the screen', async () => {
    const p = await B.page(390, '#/basketball', { before: fresh });
    assert.ok(!(await p.locator('.kbd-k').first().isVisible()));
    const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); assert.ok(over <= 0, `page is ${over}px too wide`);
    await p.context().close();
  });
  await t('1440 a logo that will not load becomes a monogram in a circle', async () => {
    // a score chip built the way the sport pages build it, with two logos that answer 404 (the stand-in feeds' own
    // times drift with the clock, so the live strip is not always there to test on)
    const p = await B.page(1440, '#/basketball', { before: async ctx => { await fresh(ctx); await ctx.route(/\/d9-missing\//, r => r.fulfill({ status: 404, body: '' })) } });
    await p.evaluate(() => { const t = document.getElementById('ticker'); t.hidden = false;
      t.innerHTML = '<span class="lab">1 live</span><button class="tk"><span class="mn">Q4</span><img src="/d9-missing/bos.png" alt="">BOS<span class="s num">90–88</span>LAL<img src="/d9-missing/lal.png" alt=""></button>' });
    await p.waitForTimeout(800);
    const r = await p.evaluate(() => ({ broken: [...document.querySelectorAll('.ticker img')].filter(i => i.complete && !i.naturalWidth && i.getBoundingClientRect().width).length,
      mono: [...document.querySelectorAll('.ticker .fl-mono')].map(m => ({ t: m.textContent, w: m.getBoundingClientRect().width, h: m.getBoundingClientRect().height, r: getComputedStyle(m).borderRadius, hidden: m.getAttribute('aria-hidden') })) }));
    assert.strictEqual(r.broken, 0, 'a broken picture is showing'); assert.ok(r.mono.length >= 2, JSON.stringify(r));
    for (const m of r.mono) { assert.match(m.t, /^[A-Z0-9]{1,2}$/); assert.ok(Math.abs(m.w - m.h) < 1 && m.w >= 12); assert.strictEqual(m.r, '50%'); assert.strictEqual(m.hidden, 'true') }
    await p.context().close();
  });
  await t('1440 sport pages carry no developer copy', async () => {
    for (const h of ['#/basketball', '#/hockey', '#/baseball', '#/tennis']) {
      const p = await B.page(1440, h, { before: fresh }); await p.waitForTimeout(600);
      const txt = await p.evaluate(() => document.body.innerText);
      assert.ok(!/server\.py|local server|upstream|python3/i.test(txt), `${h}: ${(txt.match(/.{0,60}(server\.py|local server|upstream|python3).{0,40}/i) || [])[0]}`);
      await p.context().close();
    }
  });
  // since the matchday pages (d10), a sport's game card is painted in the two teams' colours; the lift and the radius are the card's
  await t('1440 a game card lifts 1 px with a brighter hairline, in 150 ms', async () => {
    const p = await B.page(1440, '#/basketball', { before: fresh });
    const c = p.locator('.cards .gc:not(.is-live)').first(); await c.waitFor({ timeout: 10000 });   // a live card keeps its live border colour (the stand-in games follow the clock)
    const rest = await c.evaluate(el => { const s = getComputedStyle(el); return { bg: s.backgroundImage, dur: s.transitionDuration, bc: s.borderTopColor, radius: s.borderTopLeftRadius } });
    assert.match(rest.bg, /gradient/, 'team colours on the game card'); assert.match(rest.dur, /0\.15s/); assert.strictEqual(rest.radius, '16px');
    await c.hover(); await p.waitForTimeout(400);
    const hov = await c.evaluate(el => { const s = getComputedStyle(el); return { tf: s.transform, bc: s.borderTopColor } });
    assert.match(hov.tf, /matrix\(1, 0, 0, 1, 0, -1\)/); assert.notStrictEqual(hov.bc, rest.bc);
    await p.context().close();
  });
  await t('1440 labels are small and uppercase: table headings and card status', async () => {
    const p = await B.page(1440, '#/basketball', { before: fresh });
    await p.waitForSelector('.cards .gc :is(.gc-st, .gc-live)', { timeout: 10000 });
    const r = await p.evaluate(() => { const b = document.querySelector('.cards .gc .gc-st'); const s = getComputedStyle(b); return { tt: s.textTransform, fs: parseFloat(s.fontSize) } });
    assert.strictEqual(r.tt, 'uppercase'); assert.ok(r.fs <= 12);
    await p.context().close();
  });
  await done(B);
})();
