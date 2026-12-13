// Redesign v2 (Dec 12), Home and navigation in the browser: the bar (68 px since v4, Dec 13: the prototype's header, the
// active item on a gold pill) with gold only as the active mark, the global
// search (tonight's players at once, arrows and Enter into the Lab, "/" and Ctrl+K, a statistic on its own), the
// matchup strip, a play row opening the Lab with its stat and line, a star that keeps after a reload, the loading,
// slow, empty and failed states of Top plays, the phone bar and nothing wider than a 320 px phone.
// Run: node tests/redesign/home_ui.test.js
const assert = require('assert');
const { boot, t, done } = require('../ui_dec8/harness');
const { homeRoutes } = require('./home_stub');
const home = async (B, w, o = {}) => {
  const p = await B.page(w, o.path || '', { before: ctx => homeRoutes(ctx, o) });
  if (!o.path) await p.waitForSelector(o.wait || '#hub .hm-ft', { timeout: 15000 }).catch(() => {});
  return p;
};
// records flLab.open calls; with built files the Lab's bundle loads on first use and puts its own flLab in place of the
// stand-in, so the spy wraps whichever object is current, the later one included
const spy = p => p.evaluate(() => { window.__lab = [];
  const wrap = o => { if (!o || o.__spied) return o; const f = o.open; o.open = function (a) { window.__lab.push(a); return f.call(this, a) }; o.__spied = true; return o };
  let cur = wrap(window.flLab); Object.defineProperty(window, 'flLab', { configurable: true, get: () => cur, set: v => { cur = wrap(v) } }) });

(async () => {
  const B = await boot();

  await t('1440 the bar: 68 px on the second background with a hairline, the active item on a gold pill and gold nowhere else, 44 px targets, Live with its count', async () => {
    const p = await home(B, 1440); await p.waitForTimeout(600);
    const r = await p.evaluate(() => { const top = document.querySelector('.top'), cs = (e, ps) => getComputedStyle(e, ps), on = document.querySelector('.top .tbn.on'), off = document.querySelector('.top .tbn:not(.on)');
      const tok = v => { const d = document.createElement('div'); d.style.color = `var(${v})`; document.body.appendChild(d); const c = cs(d).color; d.remove(); return c };
      const bar = document.querySelector('.top-in') || top;
      return { h: Math.round(bar.getBoundingClientRect().height), bg: cs(top).backgroundColor, line: cs(top).borderBottomWidth, accent: tok('--accent'),
        on: on?.dataset.k, onBg: cs(on).backgroundColor, onPill: cs(on).backgroundColor, onClip: cs(on).backgroundClip, offPill: cs(off).backgroundColor, offColor: cs(off).color,
        tH: [...document.querySelectorAll('.top .tbn, .top .tb-ic, .top .tb-members')].filter(e => e.getClientRects().length).map(e => Math.round(e.getBoundingClientRect().height) + (e.classList.contains('tb-members') ? -2 * parseFloat(cs(e, '::before').top || 0) : 0)),
        names: [...document.querySelectorAll('.top .tbn')].map(b => b.childNodes[0]?.textContent.trim()), live: document.getElementById('tbLive')?.textContent, brand: cs(document.querySelector('.tb-brand b, .tb-brand strong, .tb-brand') ).fontStyle } });
    assert.ok(r.h >= 66 && r.h <= 70, 'bar height ' + r.h); assert.match(r.bg, /oklab|rgb/); assert.notStrictEqual(r.line, '0px', 'a hairline under the bar');
    assert.strictEqual(r.on, 'home'); assert.strictEqual(r.onPill, r.accent, 'the active item sits on a gold pill: ' + JSON.stringify(r)); assert.strictEqual(r.onClip, 'padding-box', 'the pill is inset in the 44 px target'); assert.notStrictEqual(r.offPill, r.accent, 'no gold pill behind the others');
    assert.notStrictEqual(r.offColor, r.accent, 'gold only on the active item');
    assert.ok(r.tH.every(h => h >= 44), '44 px targets: ' + r.tH);
    assert.deepStrictEqual(r.names.slice(0, 5), ['Home', 'Live', 'Lab', 'Predictions', 'Parlays']); assert.match(r.live || '', /^\d+$/, 'Live carries its count');
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  for (const [path, k] of [['#/live', 'live'], ['#/lab', 'lab'], ['#/predictions', 'pred']]) await t(`1440 ${path}: the bar marks ${k} and nothing else`, async () => {
    const p = await home(B, 1440, { path }); await p.waitForTimeout(800);
    const r = await p.evaluate(() => ({ on: [...document.querySelectorAll('.top .tbn.on')].map(b => b.dataset.k), over: document.documentElement.scrollWidth - innerWidth }));
    assert.deepStrictEqual(r.on, [k]); assert.ok(r.over <= 0, 'sideways scroll ' + r.over);
    await p.context().close();
  });

  await t('search: "/" opens it, tonight’s player answers at once, the arrows move, Enter opens the player in the Lab', async () => {
    const p = await home(B, 1440); await spy(p);
    await p.keyboard.press('/'); await p.waitForTimeout(150);
    assert.strictEqual(await p.evaluate(() => document.activeElement?.id), 'q', '"/" puts the cursor in the search');
    const t0 = Date.now(); await p.keyboard.type('Anth');
    await p.waitForSelector('#sres .gs-go', { timeout: 3000 }); const ms = Date.now() - t0;
    const r = await p.evaluate(() => ({ h: [...document.querySelectorAll('#sres .gs-g h3, #sres h3, #sres .gs-h')].map(h => h.textContent.trim()), first: document.querySelector('#sres .gs-go')?.innerText.replace(/\s+/g, ' ') }));
    assert.ok(ms < 1500, 'first results in ' + ms + ' ms'); assert.match(r.first, /^(?:[A-Z]{2} )?Anthony (Edwards|Davis) .*NBA · \d+ lines? today Lab/, 'tonight’s player, going to the Lab: ' + r.first);
    await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowUp');
    const at = await p.evaluate(() => document.activeElement?.closest('#sres') && document.activeElement.querySelector('strong')?.textContent);
    assert.match(at || '', /^Anthony /, 'the arrows walk the results');
    await p.keyboard.press('Enter'); await p.waitForTimeout(800);
    const lab = await p.evaluate(() => ({ calls: window.__lab, hash: location.hash }));
    assert.match(lab.hash, /^#\/(lab$|go\/k=lab&)/); assert.strictEqual(lab.calls[0]?.sport, 'nba'); assert.strictEqual(lab.calls[0]?.name, at, 'the Lab opens on that player');
    // and the player's page is what loads
    await p.waitForFunction(() => /[?&]player=/.test(document.getElementById('labFrame')?.src || ''), null, { timeout: 5000 });
    const src = new URL(await p.evaluate(() => document.getElementById('labFrame').src)); assert.strictEqual(src.searchParams.get('sport'), 'nba'); assert.strictEqual(src.searchParams.get('player'), at);
    await p.context().close();
  });

  await t('search: Ctrl+K opens it, Esc closes the list, a statistic on its own lists today’s lines for it on the Prop Board', async () => {
    const p = await home(B, 1440); await spy(p);
    await p.keyboard.press('Control+k'); await p.waitForTimeout(150);
    assert.strictEqual(await p.evaluate(() => document.activeElement?.id), 'q');
    await p.keyboard.type('rebounds'); await p.waitForSelector('#sres .gs-go', { timeout: 3000 }); await p.waitForTimeout(200);
    const first = await p.evaluate(() => document.querySelector('#sres .gs-go')?.innerText.replace(/\s+/g, ' '));
    assert.match(first, /^NBA rebounds Today’s lines with hit rates, on the Prop Board Prop Board/, first);
    await p.keyboard.press('Escape'); assert.ok(await p.evaluate(() => document.getElementById('sres').hidden), 'Esc closes the list');
    await p.keyboard.press('ArrowDown'); await p.waitForTimeout(200); await p.keyboard.press('ArrowDown');
    await p.keyboard.press('Enter'); await p.waitForTimeout(600);
    const c = await p.evaluate(() => window.__lab[0]); assert.deepStrictEqual(c && { sport: c.sport, tab: c.tab, stat: c.stat }, { sport: 'nba', tab: 'board', stat: 'reb' });
    await p.context().close();
  });

  await t('the matchup strip: live games first, the featured game marked, the arrow scrolls it', async () => {
    const p = await home(B, 1024);
    const r = await p.evaluate(() => { const l = document.querySelector('#hub .hm-strip-l'), tiles = [...l.querySelectorAll('.hm-mt')];
      return { n: tiles.length, live: tiles.map(x => x.classList.contains('is-live')), sel: tiles.filter(x => x.getAttribute('aria-current') === 'true').length, more: l.scrollWidth > l.clientWidth } });
    assert.ok(r.n >= 3, 'tiles: ' + r.n); const firstPre = r.live.indexOf(false); assert.ok(firstPre < 0 || !r.live.slice(firstPre).includes(true), 'live games lead: ' + r.live);
    assert.strictEqual(r.sel, 1, 'one featured game');
    if (r.more) { const before = await p.evaluate(() => document.querySelector('#hub .hm-strip-l').scrollLeft); await p.click('#hub [data-hmstrip="1"]'); await p.waitForTimeout(700);
      assert.ok(await p.evaluate(() => document.querySelector('#hub .hm-strip-l').scrollLeft) > before, 'the arrow scrolls the strip') }
    await p.context().close();
  });

  await t('a play row opens the Lab with its player, stat, line and side; the star saves it at once, says so, and keeps after a reload', async () => {
    const p = await home(B, 1440); await spy(p);
    const row = p.locator('#hub .hm-rk').first(), want = JSON.parse(await row.locator('[data-hublab]').getAttribute('data-hublab'));
    const box = await row.locator('.hm-pr-pick').boundingBox(); await p.mouse.click(box.x + 4, box.y + box.height / 2); await p.waitForTimeout(500);
    const c = await p.evaluate(() => window.__lab[0]);
    assert.deepStrictEqual(c && { player: c.player, stat: c.stat, line: c.line, side: c.side }, { player: want.player, stat: want.stat, line: want.line, side: want.side });
    await p.evaluate(() => { window.flPages?.hide?.(); window.flHub.show() }); await p.waitForSelector('#hub .hm-rk [data-hmsave]');
    const star = p.locator('#hub .hm-rk [data-hmsave]').first(), key = await star.getAttribute('data-hmsave');
    await star.click();
    assert.strictEqual(await star.getAttribute('aria-pressed'), 'true', 'pressed at once');
    await p.waitForTimeout(250);
    const said = await p.evaluate(() => [...document.querySelectorAll('[role=status], [role=alert]')].map(e => e.textContent).join(' '));
    assert.match(said, /Added to your watchlist/); assert.ok(await p.locator(`#hub .hm-rl-watch`).innerText().then(x => x.includes(want.player)), 'the watchlist card shows it');
    await p.reload({ waitUntil: 'domcontentloaded' }); await p.waitForSelector('#hub .hm-rk [data-hmsave]', { timeout: 15000 });
    assert.strictEqual(await p.locator(`#hub [data-hmsave="${key}"]`).first().getAttribute('aria-pressed'), 'true', 'still saved after a reload');
    await p.context().close();
  });

  await t('Top plays states: a skeleton the size of the card, a slow state with Try again after 8 s, the empty and the failed panels', async () => {
    let p = await home(B, 1440, { slowBoard: 30000, wait: '#hub .hm-tp-load' });
    const h = await p.evaluate(() => Math.round(document.querySelector('#hub .hm-ft-skl')?.getBoundingClientRect().height || 0));
    assert.ok(h >= 280 && h <= 310, 'skeleton height ' + h);
    await p.waitForFunction(() => /taking longer/.test(document.querySelector('#hub .hm-today')?.innerText || ''), null, { timeout: 12000 });
    assert.ok(await p.locator('#hub .hm-today [data-hubretry]').count() >= 1, 'Try again');
    await p.context().close();
    p = await home(B, 1440, { empty: true, wait: '#hub .hm-noplays' });
    assert.match(await p.locator('#hub .hm-today').innerText(), /No top plays yet/); assert.doesNotMatch(await p.locator('#hub').innerText(), /\bnull\b|undefined/);
    await p.context().close();
    p = await home(B, 1440, { failBoard: true, wait: '#hub .hm-noplays, #hub [data-hubretry]' }); await p.waitForTimeout(1500);
    assert.match(await p.locator('#hub .hm-today').innerText(), /Prices didn’t load|taking longer/);
    await p.context().close();
  });

  for (const w of [390, 320]) await t(`${w} phone: the compact bar, the bottom bar with Home lit, nothing wider than the screen`, async () => {
    const p = await home(B, w);
    const r = await p.evaluate(() => { const bar = document.getElementById('flBar'), b = bar.getBoundingClientRect();
      return { over: document.documentElement.scrollWidth - innerWidth, top: Math.round(document.querySelector('.top-in, .top').getBoundingClientRect().height), fixed: getComputedStyle(bar).position,
        bottom: Math.round(innerHeight - b.bottom), w: Math.round(b.width), on: bar.querySelector('.flb.on')?.dataset.k, tabs: [...bar.querySelectorAll('.flb')].map(x => Math.round(x.getBoundingClientRect().height)),
        small: [...document.querySelectorAll('#hub *')].filter(e => e.offsetWidth > 1 && !e.closest('.sr-only, svg') && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12).map(e => e.className).slice(0, 4) } });
    assert.ok(r.over <= 0, 'sideways scroll ' + r.over); assert.ok(r.top <= 56, 'top bar ' + r.top); assert.strictEqual(r.fixed, 'fixed'); assert.ok(r.bottom <= 1, 'sits on the bottom edge');
    assert.strictEqual(r.w, w); assert.strictEqual(r.on, 'home'); assert.ok(r.tabs.every(h => h >= 44), 'tab heights ' + r.tabs); assert.deepStrictEqual(r.small, [], 'text under 12px');
    await p.context().close();
  });

  await done(B);
})();
