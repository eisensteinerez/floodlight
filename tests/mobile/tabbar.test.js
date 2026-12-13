// Mobile pass: the bottom tab bar and the installable app, checked in the browser at 390 and 360 px.
// Five tabs (v4, Dec 13, the prototype's tab bar: Home, Live, Lab, Predictions, Parlays, words only, the lit tab on a
// gold pill), each at least 44 px; the bar is docked to the bottom edge and leaves room for the home indicator; the lit
// tab follows the screen; the top bar's magnifier opens the search and a second press closes it; the top bar's
// three dots open the More sheet from the bottom (the Watchlist and the rest live there); nothing is hidden behind the bar. The manifest opens
// the app standalone in the Floodlight colours, with icons and an iPhone launch screen for every listed size.
// Run: node tests/mobile/tabbar.test.js
const assert = require('assert'), fs = require('fs'), path = require('path');
const { boot, t, done, ROOT } = require('../ui_dec8/harness');
const floodlight = ctx => ctx.addInitScript(() => { localStorage.setItem('floodlight-theme', 'stadium-gold'); localStorage.setItem('fl.themeV', '2') });
const lit = p => p.evaluate(() => [...document.querySelectorAll('.flbar .flb[aria-current="page"]')].map(b => b.dataset.k));

(async () => {
  const B = await boot();
  const open = (w, hash = '', o = {}) => B.page(w, hash, { before: floodlight, ...o });

  for (const w of [390, 360]) await t(`${w}: five tabs in words, 44 px targets, docked to the bottom edge`, async () => {
    const p = await open(w);
    const r = await p.evaluate(() => { const bar = document.querySelector('.flbar'), b = bar.getBoundingClientRect(), s = getComputedStyle(bar);
      return { pos: s.position, left: b.left, right: innerWidth - b.right, bottom: innerHeight - b.bottom, h: b.height, label: bar.getAttribute('aria-label'), tag: bar.tagName,
        tabs: [...bar.querySelectorAll('.flb')].map(x => { const c = x.getBoundingClientRect(), sp = x.querySelector('.flb-p'); return { k: x.dataset.k, text: sp.childNodes[0].textContent.trim(), w: c.width, h: c.height, svg: !!x.querySelector('svg'), fs: getComputedStyle(sp).fontSize,
          cut: sp.scrollWidth > sp.clientWidth + 1 } }), over: document.documentElement.scrollWidth - innerWidth } });
    assert.strictEqual(r.tag, 'NAV'); assert.ok(r.label, 'the bar has no name for a screen reader'); assert.strictEqual(r.pos, 'fixed');
    assert.ok(r.left === 0 && r.right === 0 && r.bottom === 0, `not docked: ${JSON.stringify(r)}`); assert.ok(r.h <= 56 && r.h >= 49, `bar is ${r.h}px`);
    assert.deepStrictEqual(r.tabs.map(x => x.text), ['Home', 'Live', 'Lab', 'Predictions', 'Parlays']);
    for (const x of r.tabs) { assert.ok(x.w >= 44 && x.h >= 44, `${x.text} is ${x.w}×${x.h}`); assert.ok(!x.svg, `${x.text} has an icon: the prototype's tabs are words`); assert.ok(!x.cut, `${x.text} is cut`); assert.ok(parseFloat(x.fs) >= 12) }
    assert.ok(r.over <= 0, `page is ${r.over}px too wide`); assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  await t('the bar leaves room for the home indicator and the side insets (safe areas)', async () => {
    const css = fs.readFileSync(path.join(ROOT, 'mobile.css'), 'utf8'), rule = /html:root\[data-theme\] \.flbar\{[^}]+\}/.exec(css)[0];
    assert.match(rule, /height:calc\(56px \+ env\(safe-area-inset-bottom/); assert.match(rule, /env\(safe-area-inset-left/); assert.match(rule, /env\(safe-area-inset-right/);
    assert.match(fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), /viewport-fit=cover/);
  });

  await t('390: the lit tab sits on a gold pill and follows the screen', async () => {
    for (const [hash, want] of [['', 'home'], ['#/lab/props', 'lab'], ['#/lab', 'lab'], ['#/lab/watchlist', 'lab'], ['#/basketball', 'live'], ['#/live', 'live'], ['#/predictions', 'pred'], ['#/parlays', 'parlays'], ['#/settings', null]]) {
      const p = await open(390, hash); assert.deepStrictEqual(await lit(p), want ? [want] : [], hash || 'Home');
      if (!want) { await p.context().close(); continue }
      const c = await p.evaluate(() => { const on = document.querySelector('.flbar .flb.on .flb-p'), off = document.querySelector('.flbar .flb:not(.on) .flb-p'); return { on: getComputedStyle(on).backgroundColor, off: getComputedStyle(off).backgroundColor, accent: getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() } });
      // amber = the theme's accent token (Stadium Gold: #EBC66D), not a fixed hex that drifts with every palette pass
      const hex = c.accent.replace('#', ''), acc = `rgb(${parseInt(hex.slice(0, 2), 16)}, ${parseInt(hex.slice(2, 4), 16)}, ${parseInt(hex.slice(4, 6), 16)})`;
      assert.match(c.accent, /^#[0-9a-f]{6}$/i); assert.strictEqual(c.on, acc, `the lit tab's pill is ${c.on}, the accent is ${c.accent}`); assert.notStrictEqual(c.off, c.on); await p.context().close();
    }
  });

  await t('390: Live opens Live, Lab the Lab, Predictions the predictions, Home goes home; Back returns to the screen before', async () => {
    const p = await open(390);
    await p.locator('.flb[data-k="live"]').click(); await p.waitForTimeout(1200);
    assert.strictEqual(await p.evaluate(() => location.hash), '#/live'); assert.deepStrictEqual(await lit(p), ['live']);
    await p.locator('.flb[data-k="lab"]').click(); await p.waitForTimeout(1200);
    assert.match(await p.evaluate(() => location.hash), /^#\/lab/); assert.deepStrictEqual(await lit(p), ['lab']);
    await p.locator('.flb[data-k="pred"]').click(); await p.waitForTimeout(1200);
    assert.strictEqual(await p.evaluate(() => location.hash), '#/predictions'); assert.deepStrictEqual(await lit(p), ['pred']);
    await p.goBack(); await p.waitForTimeout(1000);
    assert.match(await p.evaluate(() => location.hash), /^#\/lab/); assert.deepStrictEqual(await lit(p), ['lab'], 'Back from Predictions lands on the Lab');
    await p.locator('.flb[data-k="home"]').click(); await p.waitForTimeout(900);
    assert.deepStrictEqual(await lit(p), ['home']); assert.ok(await p.evaluate(() => document.documentElement.classList.contains('hub-on')));
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  await t('414: the Lab strip ends in More, which lists every Lab page and opens the one chosen', async () => {
    const p = await open(414, '#/lab/trends'); await p.waitForSelector('#labNav .lab-more', { timeout: 10000 });
    const r = await p.evaluate(() => { const n = document.getElementById('labNav'), a = n.querySelector('ul [aria-current="page"]').getBoundingClientRect(), u = n.querySelector('ul').getBoundingClientRect(), b = n.querySelector('.lab-more').getBoundingClientRect(); return { inView: a.left >= u.left && a.right <= u.right, h: b.height, w: b.width, right: b.right, vw: innerWidth } });
    assert.ok(r.inView, 'the open tab is not in view'); assert.ok(r.h >= 44 && r.w >= 44 && r.right <= r.vw, JSON.stringify(r));
    await p.click('#labNav .lab-more'); const pop = await p.evaluate(() => { const q = document.getElementById('labMorePop'); return { open: !q.hidden, n: q.querySelectorAll('a').length, tabs: document.querySelectorAll('#labNav ul a').length, on: q.querySelector('[aria-current="page"]')?.textContent, exp: document.querySelector('.lab-more').getAttribute('aria-expanded') } });
    assert.ok(pop.open); assert.strictEqual(pop.n, pop.tabs); assert.ok(pop.n >= 9); assert.strictEqual(pop.on, 'Trends'); assert.strictEqual(pop.exp, 'true');
    await p.keyboard.press('Escape'); assert.ok(await p.evaluate(() => document.getElementById('labMorePop').hidden), 'Escape leaves it open');
    await p.click('#labNav .lab-more'); await p.click('#labMorePop a[href="#/lab/watchlist"]'); await p.waitForTimeout(1200);
    const after = await p.evaluate(() => ({ hash: location.hash, on: document.querySelector('#labNav ul [aria-current="page"]')?.textContent, more: !!document.querySelector('#labNav .lab-more'), shut: document.getElementById('labMorePop')?.hidden !== false }));
    assert.deepStrictEqual(after, { hash: '#/lab/watchlist', on: 'Watchlist', more: true, shut: true }); assert.deepStrictEqual(p.errors, []); await p.context().close();
    const d = await open(1280, '#/lab/trends'); await d.waitForSelector('#labNav ul a'); await d.waitForTimeout(500);
    assert.ok(await d.evaluate(() => { const b = document.querySelector('#labNav .lab-more'); return !b || !b.getClientRects().length }), 'More shows on a desktop'); await d.context().close();
  });

  await t('390: Live shows the live count', async () => {
    const p = await open(390, '#/basketball');
    const r = await p.evaluate(() => { const g = document.querySelector('.flb[data-k="live"]'), b = g.querySelector('b'); return { n: b.hidden ? 0 : +b.textContent, name: g.getAttribute('aria-label') } });
    assert.ok(r.n >= 1, 'no live count'); assert.strictEqual(r.name, `Live, ${r.n} live now`); await p.context().close();
  });

  await t('390: the magnifier opens the search with the cursor in it; the tab bar stays; a second press closes it', async () => {
    const p = await open(390); const s = p.locator('#tbSearch');
    await s.click(); await p.waitForTimeout(500);
    assert.strictEqual(await p.evaluate(() => document.activeElement?.id), 'q'); assert.ok(await s.isVisible(), 'no magnifier in the top bar'); assert.strictEqual(await s.getAttribute('aria-expanded'), 'true');
    await p.keyboard.type('lak'); await p.waitForTimeout(1200);
    const r = await p.evaluate(() => { const res = document.querySelector('.sresults'), bar = document.querySelector('.flbar'); return { res: res && !res.hidden ? res.getBoundingClientRect().bottom : null, bar: bar.getClientRects().length ? bar.getBoundingClientRect().top : null, fs: getComputedStyle(document.getElementById('q')).fontSize } });
    assert.ok(r.bar != null, 'the tab bar went away'); assert.ok(r.res != null && r.res <= r.bar + 1, `results run under the bar: ${JSON.stringify(r)}`);
    assert.ok(parseFloat(r.fs) >= 16, `the search field is ${r.fs}: an iPhone would zoom in`);
    await s.click(); await p.waitForTimeout(500);
    assert.ok(!(await p.evaluate(() => document.querySelector('.top').classList.contains('search-open')))); assert.deepStrictEqual(await lit(p), ['home']);
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  await t('390: the three dots open the More sheet from the bottom: a heading and Close, the ways in for a guest, then the rest of the app; the page behind stays put', async () => {
    const p = await open(390); const a = p.locator('#flDots');
    assert.strictEqual(await a.getAttribute('aria-haspopup'), 'dialog');
    await a.click(); await p.waitForTimeout(600);
    const r = await p.evaluate(() => { const d = document.querySelector('.flsheet'), b = d.getBoundingClientRect(); return { role: d.getAttribute('role'), modal: d.getAttribute('aria-modal'), w: b.width, bottom: innerHeight - b.bottom, top: b.top,
      guest: [...d.querySelectorAll('.flsheet-acts .flsheet-i')].map(x => x.textContent.trim()), items: [...d.querySelectorAll('#flSheetMore .flsheet-i')].filter(x => !x.hidden).map(x => x.querySelector('span').textContent),
      small: [...d.querySelectorAll('button')].filter(x => x.getClientRects().length && x.getBoundingClientRect().height < 44).length, focus: !!document.activeElement.closest('.flsheet') } });
    assert.strictEqual(r.role, 'dialog'); assert.strictEqual(r.modal, 'true'); assert.ok(r.w >= 388 && r.bottom === 0 && r.top > 40, `not a bottom sheet: ${JSON.stringify(r)}`);
    assert.deepStrictEqual(r.guest, ['Sign in', 'Create account']); for (const x of ['Watchlist', 'Track record', 'Alerts', 'Settings']) assert.ok(r.items.includes(x), `${x} is missing from the sheet`);
    assert.strictEqual(r.small, 0); assert.ok(r.focus, 'focus did not move into the sheet'); assert.strictEqual(await a.getAttribute('aria-expanded'), 'true');
    const h = await p.evaluate(() => ({ head: document.getElementById('flSheetH')?.textContent, x: !!document.querySelector('.flsheet [data-sheet-x]'), locked: getComputedStyle(document.body).overflow === 'hidden' }));
    assert.deepStrictEqual(h, { head: 'More', x: true, locked: true });
    // Tab stays inside the sheet
    for (let i = 0; i < 40; i++) await p.keyboard.press('Tab');
    assert.ok(await p.evaluate(() => !!document.activeElement.closest('.flsheet')), 'Tab left the sheet');
    await p.keyboard.press('Escape'); await p.waitForTimeout(300); assert.ok(await p.evaluate(() => document.getElementById('flSheet').hidden));
    assert.ok(await p.evaluate(() => document.activeElement?.id === 'flDots' && getComputedStyle(document.body).overflow !== 'hidden'), 'focus did not go back to the dots, or the page stayed locked');
    await a.click(); await p.waitForTimeout(400); await p.locator('#flSheetMore .flsheet-i', { hasText: 'Watchlist' }).click(); await p.waitForTimeout(900);
    assert.strictEqual(await p.evaluate(() => location.hash), '#/lab/watchlist'); assert.ok(await p.evaluate(() => document.getElementById('flSheet').hidden));
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  await t('390: a signed-in member sees their name, their plan and Sign out in the sheet', async () => {
    const p = await open(390, '', { role: 'member' });
    await p.locator('#flDots').click(); await p.waitForTimeout(600);
    const r = await p.evaluate(() => ({ who: document.querySelector('.flsheet-who b')?.textContent, acts: [...document.querySelectorAll('.flsheet-acts .flsheet-i')].map(x => x.textContent.trim()) }));
    assert.strictEqual(r.who, 'U'); assert.deepStrictEqual(r.acts, ['Account and plan', 'Sign out']); await p.context().close();
  });

  await t('1440: no tab bar on a desktop', async () => {
    const p = await open(1440); assert.ok(!(await p.locator('.flbar').isVisible())); await p.context().close();
  });

  await t('the installed app: standalone, Floodlight colours, icons, and a launch screen for each iPhone size', async () => {
    const m = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.webmanifest'), 'utf8')), html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    // the page colour: the default theme's entry in the first-paint script (Stadium Gold, #080A0F)
    const one = /var ONE='([a-z-]+)'/.exec(html)[1], page = new RegExp(`'${one}':\\['dark','(#[0-9A-Fa-f]{6})'`).exec(html)[1], rgb = [1, 3, 5].map(i => parseInt(page.slice(i, i + 2), 16));
    assert.strictEqual(one, 'stadium-gold'); assert.match(fs.readFileSync(path.join(ROOT, 'tokens.css'), 'utf8'), new RegExp(`--bg:${page}`, 'i'), 'the page colour is the theme background');
    assert.strictEqual(m.display, 'standalone'); assert.strictEqual(m.theme_color, page); assert.strictEqual(m.background_color, page); assert.strictEqual(m.start_url, '/');
    assert.ok(m.icons.some(i => i.sizes === '192x192') && m.icons.some(i => i.sizes === '512x512' && i.purpose === 'any') && m.icons.some(i => i.purpose === 'maskable'));
    assert.ok(html.includes(`<meta name="theme-color" content="${page}">`), 'theme-color meta is the page colour'); assert.match(html, /apple-mobile-web-app-capable" content="yes"/); assert.match(html, /<link rel="apple-touch-icon"/);
    const splash = [...html.matchAll(/apple-touch-startup-image" href="([^"]+)" media="\(device-width:(\d+)px\) and \(device-height:(\d+)px\) and \(-webkit-device-pixel-ratio:(\d)\)/g)];
    assert.ok(splash.length >= 8, `only ${splash.length} launch screens`);
    for (const f of [...m.icons.map(i => i.src), 'icons/apple-touch-icon.png', ...splash.map(s => s[1])]) {
      const r = await fetch(B.base + f); assert.strictEqual(r.status, 200, f); const buf = Buffer.from(await r.arrayBuffer());
      const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20), s = splash.find(x => x[1] === f);
      if (s) assert.deepStrictEqual([w, h], [s[2] * s[4], s[3] * s[4]], `${f} is ${w}×${h}`);
      // the corner pixel is the page colour, so the launch screen and the icon meet the page without a seam
      const zlib = require('zlib'); let o = 8, idat = []; while (o < buf.length) { const len = buf.readUInt32BE(o), type = buf.toString('ascii', o + 4, o + 8); if (type === 'IDAT') idat.push(buf.subarray(o + 8, o + 8 + len)); o += 12 + len }
      const px = zlib.inflateSync(Buffer.concat(idat)); assert.deepStrictEqual([px[1], px[2], px[3]], rgb, `${f} corner`);
    }
    const r = await fetch(B.base + 'manifest.webmanifest'); assert.strictEqual(r.status, 200);
  });

  await done(B);
})();
