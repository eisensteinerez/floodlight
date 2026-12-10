// Erez's list, items 2 and 3. Tab bars scroll sideways with a fade instead of clipping, and the chosen tab sits clear
// of the fade. Item 3: readable text in the Floodlight theme. On the sport page, a game, the player page (every tab),
// the Lab, Predictions and Pick history, at 1440 and 390: no text under 12 px; paragraphs (helper notes) at 13 px or
// more; text contrast at least 4.5:1 (3:1 when large) against what is actually behind it; numbers in tabular figures.
// Run: node tests/design/d12_readability.test.js
const assert = require('assert');
const { boot, t, done } = require('../ui_dec8/harness');
const STUB = require('./_player_stub');

const AUDIT = () => {
  const parse = c => { const m = c.match(/[\d.]+/g); return m ? m.map(Number) : [0, 0, 0, 1] };
  const lum = ([r, g, b]) => [r, g, b].map(v => v / 255).map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((a, v, i) => a + v * [.2126, .7152, .0722][i], 0);
  const bgOf = el => { let n = el; const stack = []; while (n && n.nodeType === 1) { const s = getComputedStyle(n); if (s.backgroundImage !== 'none' && !/gradient/.test(s.backgroundImage)) return null;
    const stops = /gradient/.test(s.backgroundImage) ? (s.backgroundImage.match(/rgba?\([^)]*\)/g) || []).map(parse).filter(x => (x[3] ?? 1) >= .99) : [];   // an opaque gradient fill (a gold pill): its average colour
    if (stops.length) { stack.push([0, 1, 2].map(i => stops.reduce((t, x) => t + x[i], 0) / stops.length).concat(1)); break }
    const c = parse(s.backgroundColor); if (c[3] === undefined) c[3] = 1; if (c[3] > 0) { stack.push(c); if (c[3] >= .99) break } n = n.parentElement }
    let base = [10, 11, 13]; for (const c of stack.reverse()) base = base.map((v, i) => v * (1 - c[3]) + c[i] * c[3]); return base };
  const bad = [];
  for (const el of document.querySelectorAll('body *')) {
    const txt = [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim(); if (!txt || !/[A-Za-z0-9]/.test(txt)) continue;
    if (el.closest('.sr-only,[aria-hidden="true"],svg,.kit-skel,.skip,[hidden],.fl-photo-credit')) continue;
    const s = getComputedStyle(el); if (s.visibility === 'hidden' || s.display === 'none') continue;
    const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.right < 0 || r.left > innerWidth) continue;
    let op = 1; for (let n = el; n && n.nodeType === 1; n = n.parentElement) op *= +getComputedStyle(n).opacity; if (op < .2) continue;   // fading in or out
    const clip = /text/.test(s.backgroundClip || s.webkitBackgroundClip || '') && /gradient/.test(s.backgroundImage);   // metal display type: the gradient is the ink
    const stops = clip ? (s.backgroundImage.match(/rgba?\([^)]*\)/g) || []).map(parse) : [];
    const fs = parseFloat(s.fontSize), fg = stops.length ? [0, 1, 2].map(i => stops.reduce((t, x) => t + x[i], 0) / stops.length).concat(1) : parse(s.color), a = (fg[3] ?? 1) * op, bg = clip ? bgOf(el.parentElement) : bgOf(el);
    const where = `${el.tagName.toLowerCase()}${typeof el.className === 'string' && el.className ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : ''} in .${(el.parentElement?.className || '').toString().split(' ')[0]}`;
    if (fs < 11.95) bad.push(`${where}: ${fs}px "${txt.slice(0, 30)}"`);
    else if (el.tagName === 'P' && fs < 12.95 && !el.closest('.kit-fbar,.kit-state,.la-tour,.flb,.fl-foot')) bad.push(`${where}: paragraph at ${fs}px "${txt.slice(0, 30)}"`);
    if (!bg) continue;
    const col = fg.slice(0, 3).map((v, i) => v * a + bg[i] * (1 - a)), L1 = lum(col), L2 = lum(bg), cr = (Math.max(L1, L2) + .05) / (Math.min(L1, L2) + .05);
    const big = fs >= 24 || (fs >= 18.66 && +s.fontWeight >= 700);
    if (cr < (big ? 3 : 4.5) - .05) bad.push(`${where}: contrast ${cr.toFixed(2)} "${txt.slice(0, 30)}"`);
  }
  return [...new Set(bad)];
};
const open = (B, w, hash, o = {}) => B.page(w, hash, { clock: STUB.NOW, tz: 'America/New_York', role: o.role, before: async ctx => { await ctx.addInitScript(() => localStorage.setItem('floodlight-theme', 'floodlight')); await STUB.stub(ctx, o.stub) } });

(async () => {
  const B = await boot();
  for (const w of [1440, 390]) {
    await t(`${w}: sport page, a game, the Lab, Predictions and Pick history`, async () => {
      const bad = [];
      for (const h of ['#/basketball', '#/lab', '#/predictions', '#/history']) {
        const p = await open(B, w, h, { role: 'member' }); await p.waitForTimeout(2200);
        bad.push(...(await p.evaluate(AUDIT)).map(x => `${h} ${x}`));
        if (h === '#/basketball') { const g = await p.$('[data-bbgame]'); if (g) { await g.click(); await p.waitForTimeout(1500); bad.push(...(await p.evaluate(AUDIT)).map(x => `game ${x}`)) } }
        await p.context().close();
      }
      assert.deepStrictEqual(bad, []);
    });
    await t(`${w}: the player page, every tab`, async () => {
      const p = await open(B, w, '#/player/nba/lebron-james-1966'); await p.waitForFunction(() => /LeBron/.test(document.querySelector('#sheet')?.textContent || ''), null, { timeout: 10000 }); await p.waitForTimeout(1200);
      const bad = (await p.evaluate(AUDIT)).map(x => `Overview ${x}`);
      for (const tab of ['Game log', 'Splits', 'Career', 'All stats']) {
        await p.evaluate(t => [...document.querySelectorAll('#sheet [role=tab]')].find(b => b.textContent.trim().startsWith(t))?.click(), tab); await p.waitForTimeout(800);
        bad.push(...(await p.evaluate(AUDIT)).map(x => `${tab} ${x}`));
      }
      const num = await p.evaluate(() => getComputedStyle(document.querySelector('#sheet td') || document.body).fontVariantNumeric);
      assert.match(num, /tabular-nums/); assert.deepStrictEqual([...new Set(bad)], []); await p.context().close();
    });
  }
  await t('390 and 1280: a game’s header fits the screen; its tabs scroll with fades and the chosen tab is clear of the fade', async () => {
    for (const w of [390, 1280]) {
      const p = await open(B, w, '#/basketball', { stub: { slate: true } }); await p.waitForTimeout(1500); await (await p.$('[data-bbgame]')).click(); await p.waitForTimeout(1500);
      const r = await p.evaluate(() => { const t = document.querySelector('#sheet .tabs'), s = getComputedStyle(t), on = t.querySelector('[aria-selected="true"]'), a = on.getBoundingClientRect(), b = t.getBoundingClientRect();
        return { n: t.children.length, over: t.scrollWidth > t.clientWidth, ov: s.overflowX, wrap: s.flexWrap, fade: t.classList.contains('more-r') || t.classList.contains('more-l'), clear: a.left >= b.left + 30 - 1 || t.scrollLeft === 0, clearR: a.right <= b.right - 30 + 1 || t.scrollLeft + t.clientWidth >= t.scrollWidth - 1, oneRow: new Set([...t.children].map(c => Math.round(c.getBoundingClientRect().top))).size } });
      const hero = await p.evaluate(() => [...document.querySelectorAll('#sheet .hero .board > *')].map(c => { const r = c.getBoundingClientRect(); return { cls: c.className, l: Math.round(r.left), r: Math.round(r.right), over: c.scrollWidth > c.clientWidth + 1, sw: c.scrollWidth, cw: c.clientWidth, txt: c.textContent.trim().slice(0, 30) } }));
      for (const h of hero) { assert.ok(h.l >= 0 && h.r <= w, `the game header's ${h.cls} runs off the screen: ${JSON.stringify(h)}`); assert.ok(!h.over, `${h.cls} is cut off at ${w}: ` + JSON.stringify(hero)) }
      assert.strictEqual(r.ov, 'auto'); assert.strictEqual(r.wrap, 'nowrap'); assert.strictEqual(r.oneRow, 1, 'tabs never wrap or clip');
      if (r.over) { assert.ok(r.fade, 'a fade shows there is more'); assert.ok(r.clear && r.clearR, 'the chosen tab is clear of the fade ' + w + JSON.stringify(r)) }
      await p.context().close();
    }
  });
  await done(B);
})();
