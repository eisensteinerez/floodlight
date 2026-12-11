// The main Lab chart, editorial (Erez, Dec 11): slim flat bars, the line as a thin gold rule named at the edge ("Line
// 24.5"), a faint wash on the winning side, hits teal and misses coral by the chosen side, a game on the line a push that
// counts as neither, no number on every bar, a handful of real dates, and one game at a time from the pointer, a tap
// or the arrow keys, in the app's one tooltip. Also the Lab's other charts and hero: the same gold line, no glow, no
// gold badges. Stand-in player: tests/fixtures/lab_player.js (30 games, newest Dec 10, PrizePicks points line 24.5).
// Run: node tests/design/d23_lab_chart.test.js
const assert = require('assert');
const { boot, t, done } = require('../ui_dec8/harness');
const F = require('../fixtures/lab_player');

const GOLD = 'rgb(231, 185, 79)', TEAL = 'rgb(36, 170, 142)', CORAL = 'rgb(229, 96, 75)';
const LAST10 = F.player().games.slice(0, 10), VALS = LAST10.map(g => g.v.pts).reverse();   // oldest first, as drawn
const DAY = d => new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

async function open(B, w, q = '') {
  const touch = w < 500, ctx = await B.browser.newContext({ viewport: { width: w, height: 900 }, isMobile: touch, hasTouch: touch, timezoneId: 'America/New_York' });
  await ctx.addInitScript(() => { localStorage.setItem('floodlight-theme', 'stadium-gold'); localStorage.setItem('fl.labTour', '"done"') });
  await ctx.route(/\/api\/lab\/player\?/, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(F.player()) }));
  const p = await ctx.newPage(); p.errors = []; p.on('pageerror', e => p.errors.push(e.message));
  await p.goto(B.base + 'lab?player=Test%20Guard&sport=nba&stat=pts' + q); await p.waitForSelector('#chart .bars .b', { timeout: 15000 });
  await p.waitForTimeout(250); return p;
}
const picked = p => p.evaluate(() => { const bs = [...document.querySelectorAll('#chart .bars .b')], tip = document.getElementById('tip');
  return { at: bs.findIndex(b => b.classList.contains('on')), on: bs.filter(b => b.classList.contains('on')).length, tip: tip.style.display === 'block' ? tip.innerText.replace(/\s+/g, ' ').trim() : '',
    live: document.getElementById('chLive')?.textContent || '', dim: bs.length > 1 ? +getComputedStyle(bs.find(b => !b.classList.contains('on')).querySelector('i')).opacity : 1 } });
const cls = p => p.$$eval('#chart .bars .b', bs => bs.map(b => ['hit', 'miss', 'push'].find(c => b.classList.contains(c)) || '?'));
const want = (line, side) => VALS.map(v => v === line ? 'push' : (v > line) === (side === 'over') ? 'hit' : 'miss');

(async () => {
  const B = await boot();

  await t('1440: slim flat bars, one gold rule named "Line 24.5" past the plot, no number on every bar, a few real dates, the sample in the title', async () => {
    const p = await open(B, 1440);
    const r = await p.evaluate(() => {
      const bars = document.querySelector('#chart .bars'), bs = [...bars.querySelectorAll('.b')], card = getComputedStyle(bars.closest('.card'));
      const fill = bs.map(b => { const i = b.querySelector('i'), cs = getComputedStyle(i); return { w: i.getBoundingClientRect().width, r: parseFloat(cs.borderTopLeftRadius), img: cs.backgroundImage } });
      const shown = el => el && getComputedStyle(el).display !== 'none' && getComputedStyle(el).visibility !== 'hidden' && +getComputedStyle(el).opacity > 0;
      const ln = bars.querySelector('.ln'), ls = getComputedStyle(ln), lab = ln.querySelector('span');
      const grid = [...bars.querySelectorAll('.gl:not(.zero)')].map(g => getComputedStyle(g).borderTopColor);
      return { n: bs.length, fill, ems: bs.filter(b => shown(b.querySelector('em'))).length, color: ls.borderTopColor, lw: parseFloat(ls.borderTopWidth), text: lab.textContent.trim(),
        labL: lab.getBoundingClientRect().left, lnR: ln.getBoundingClientRect().right, labR: lab.getBoundingClientRect().right, vw: innerWidth,
        dates: bs.map(b => b.querySelector('.bl')).filter(shown).map(x => x.textContent.trim()), head: document.querySelector('#chart .chh').innerText.replace(/\s+/g, ' '),
        shadow: card.boxShadow, bw: parseFloat(card.borderTopWidth), grid, focusable: bs.filter(b => b.tabIndex >= 0).length, role: bars.getAttribute('role'), label: bars.getAttribute('aria-label') };
    });
    assert.strictEqual(r.n, 10, 'the last 10 games');
    assert.ok(r.fill.every(f => f.w >= 4 && f.w <= 18 && f.r <= 2 && f.img === 'none'), 'slim, flat, barely rounded: ' + JSON.stringify(r.fill[0]));
    assert.strictEqual(r.ems, 0, 'no number above every bar until a game is picked');
    assert.strictEqual(r.color, GOLD); assert.ok(r.lw > 0 && r.lw <= 2, 'a thin rule: ' + r.lw);
    assert.strictEqual(r.text, 'Line 24.5');
    assert.ok(r.labL >= r.lnR - 1 && r.labR <= r.vw, `the label sits at the plot's edge, inside the page: ${r.labL} ${r.lnR} ${r.labR}`);
    assert.ok(r.dates.length >= 3 && r.dates.length <= 8, 'a few dates, not one per bar: ' + r.dates);
    assert.ok(r.dates.every(d => /^[A-Z][a-z]{2} \d{1,2}$/.test(d)), 'dates, not opponents: ' + r.dates);
    const ts = r.dates.map(d => Date.parse(`${d} 2026`)); assert.ok(ts.every((x, i) => !i || x > ts[i - 1]), 'oldest on the left: ' + r.dates);
    assert.strictEqual(r.dates[r.dates.length - 1], DAY(LAST10[0].date), 'the newest game is always dated');
    assert.match(r.head, new RegExp(`10 games · ${DAY(LAST10[9].date)} to ${DAY(LAST10[0].date)}`));
    assert.strictEqual(r.shadow, 'none'); assert.strictEqual(r.bw, 0, 'no box around the chart');
    assert.ok(r.grid.length && r.grid.every(c => { const a = /rgba\([^)]*,\s*([\d.]+)\)/.exec(c); return a && +a[1] <= 0.16 }), 'very light gridlines: ' + r.grid);
    assert.strictEqual(r.focusable, 0, 'one tab stop for the chart, not one per bar'); assert.strictEqual(r.role, 'group');
    assert.match(r.label, /oldest first.*Line 24\.5.*Over in \d+ of \d+.*arrow keys/);
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  await t('Over and Under: hits teal and misses coral by the chosen side, the wash on the winning side, a game on the line is a push and counts as neither', async () => {
    const L = VALS[VALS.length - 1], p = await open(B, 1440, `&line=${L}`);   // the newest game finished on the line
    const read = () => p.evaluate(() => { const bs = [...document.querySelectorAll('#chart .bars .b')], z = document.querySelector('#chart .zn.hit').getBoundingClientRect(), l = document.querySelector('#chart .ln').getBoundingClientRect();
      return { bg: bs.map(b => getComputedStyle(b.querySelector('i')).backgroundColor), key: document.querySelector('#chart .key').innerText, wash: z.top < l.top - 2 ? 'above' : 'below', sum: document.querySelector('.sum')?.innerText || '' } });
    let c = await cls(p), r = await read();
    assert.deepStrictEqual(c, want(L, 'over'));
    assert.match(r.key, /Push/, 'the key names the push');
    c.forEach((k, i) => assert.ok(k === 'hit' ? r.bg[i] === TEAL : k === 'miss' ? r.bg[i] === CORAL : ![TEAL, CORAL].includes(r.bg[i]), `${k} ${r.bg[i]}`));
    assert.strictEqual(r.wash, 'above');
    await p.click('[data-side="under"]'); await p.waitForTimeout(200);
    c = await cls(p); r = await read();
    assert.deepStrictEqual(c, want(L, 'under'), 'for the Under, games below the line are the hits');
    assert.strictEqual(r.wash, 'below');
    const hits = c.filter(k => k === 'hit').length, dec = c.filter(k => k !== 'push').length;
    assert.match(r.sum, new RegExp(`${hits} of ${dec}\\b`), 'the push is left out of the count: ' + r.sum);
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  await t('Keyboard: one tab stop; focus picks the newest game, the arrows, Home and End walk the games, the live region reads each, Escape lets go', async () => {
    const p = await open(B, 1440);
    await p.focus('#chart .bars'); await p.waitForTimeout(300); let s = await picked(p);   // past the short fade
    assert.strictEqual(s.at, 9, 'focus starts on the newest game');
    const g = LAST10[0];
    assert.ok(s.tip.includes(DAY(g.date)) && s.tip.includes(g.oppAbbr) && /\b[WL] \d+-\d+/.test(s.tip) && /\d+ min/.test(s.tip), 'date, opponent, result and minutes: ' + s.tip);
    assert.ok(s.tip.includes(`${g.v.pts} points`) && /(Over|Under) 24\.5 by [\d.]+ · (hit|miss)/.test(s.tip), 'the value and where it landed: ' + s.tip);
    assert.ok(s.dim < 0.6, 'the other games step back: ' + s.dim);
    await p.keyboard.press('ArrowLeft'); s = await picked(p);
    assert.strictEqual(s.at, 8); assert.ok(s.live.includes(`${LAST10[1].v.pts} points`) && /Over|Under|Push/.test(s.live), 'read out: ' + s.live);
    await p.keyboard.press('Home'); assert.strictEqual((await picked(p)).at, 0);
    await p.keyboard.press('ArrowLeft'); assert.strictEqual((await picked(p)).at, 0, 'stops at the oldest');
    await p.keyboard.press('End'); assert.strictEqual((await picked(p)).at, 9);
    await p.keyboard.press('Escape'); s = await picked(p);
    assert.strictEqual(s.on, 0); assert.strictEqual(s.tip, '');
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  await t('Pointer: the game under the pointer is picked and its card shows; leaving the chart lets it go', async () => {
    const p = await open(B, 1440);
    const b = (await p.$$('#chart .bars .b'))[3], box = await b.boundingBox();
    await p.mouse.move(box.x + box.width / 2, box.y + box.height - 12); await p.waitForTimeout(100);
    let s = await picked(p);
    assert.strictEqual(s.at, 3); assert.ok(s.tip.includes(DAY(LAST10[6].date)), s.tip);
    await p.mouse.move(5, 5); await p.waitForTimeout(100); s = await picked(p);
    assert.strictEqual(s.on, 0); assert.strictEqual(s.tip, '');
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  await t('390, touch: a tap keeps one game and its card open, a tap elsewhere closes it; nothing overflows and the controls are 44 px', async () => {
    const p = await open(B, 390);
    const i = await (await p.$$('#chart .bars .b i'))[5].boundingBox();
    await p.evaluate(y => scrollTo(0, y), Math.max(0, i.y - 300)); await p.waitForTimeout(150);
    const j = await (await p.$$('#chart .bars .b i'))[5].boundingBox();
    await p.touchscreen.tap(j.x + j.width / 2, j.y + j.height - 6); await p.waitForTimeout(400);
    let s = await picked(p);
    assert.strictEqual(s.at, 5); assert.ok(s.tip.includes(DAY(LAST10[4].date)), 'the card stays after the finger lifts: ' + s.tip);
    const h = await (await p.$('#chart .chh b')).boundingBox();
    await p.touchscreen.tap(h.x + 4, h.y + h.height / 2); await p.waitForTimeout(150); s = await picked(p);
    assert.strictEqual(s.on, 0); assert.strictEqual(s.tip, '');
    const r = await p.evaluate(() => { const ln = document.querySelector('#chart .ln span').getBoundingClientRect(), shown = el => getComputedStyle(el).display !== 'none';
      return { over: document.documentElement.scrollWidth - innerWidth, labR: ln.right, vw: innerWidth, dates: [...document.querySelectorAll('#chart .bl')].filter(shown).length,
        small: [...document.querySelectorAll('#chart .back button, #chart .back input, #chart .avg-t')].filter(e => shown(e) && e.getBoundingClientRect().height < 44).map(e => e.outerHTML.slice(0, 50)),
        font: Math.min(...[...document.querySelectorAll('#chart .chh *, #chart .bl, #chart .gl span, #chart .ln span, #chart .back *')].filter(e => shown(e) && e.textContent.trim()).map(e => parseFloat(getComputedStyle(e).fontSize))) } });
    assert.ok(r.over <= 0, 'no sideways scroll: ' + r.over);
    assert.ok(r.labR <= r.vw, 'the line label stays on screen');
    assert.ok(r.dates >= 2 && r.dates <= 4, 'about four dates on a phone: ' + r.dates);
    assert.deepStrictEqual(r.small, [], 'touch targets under 44 px');
    assert.ok(r.font >= 12, 'text under 12 px: ' + r.font);
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  await t('One tooltip: the raised surface with a hairline and the outcome in its ink colour, never the gold pill', async () => {
    const p = await open(B, 1440);
    await p.focus('#chart .bars');
    const r = await p.evaluate(() => { const t = getComputedStyle(document.getElementById('tip')), o = document.querySelector('#tip .t-r'), oc = getComputedStyle(o);
      return { bg: t.backgroundColor, fg: t.color, bw: parseFloat(t.borderTopWidth), rad: parseFloat(t.borderTopLeftRadius), out: o.className, oc: oc.color, fs: parseFloat(oc.fontSize) } });
    assert.strictEqual(r.bg, 'rgb(23, 25, 28)'); assert.strictEqual(r.fg, 'rgb(241, 238, 223)');
    assert.strictEqual(r.bw, 1); assert.ok(r.rad <= 8, 'radius ' + r.rad);
    assert.strictEqual(r.oc, /hit/.test(r.out) ? 'rgb(79, 209, 174)' : /miss/.test(r.out) ? 'rgb(255, 138, 117)' : 'rgb(163, 163, 154)');
    assert.ok(r.fs >= 12);
    await p.context().close();
  });

  await t('No theatrics: bars are drawn at their height at once; the meter has no glow; recent results are plain letters; the other charts use the same gold line', async () => {
    const p = await open(B, 1440);
    const r = await p.evaluate(() => ({
      anim: [...document.querySelectorAll('#chart .bars .b i, #chart .bars .b')].reduce((a, e) => a + e.getAnimations().length, 0),
      fresh: !!document.querySelector('#chart .card.chart.fresh'),
      meter: [...document.querySelectorAll('.hm')].map(e => getComputedStyle(e).boxShadow),
      form: [...document.querySelectorAll('.form i')].map(e => [getComputedStyle(e).backgroundColor, getComputedStyle(e).borderTopLeftRadius]),
      glow: [...document.querySelectorAll('.hero-bg')].filter(e => getComputedStyle(e).display !== 'none').length,
      dist: (() => { const d = document.querySelector('.distl'); return d && [getComputedStyle(d).borderLeftColor, d.textContent.trim()] })(),
      lad: (() => { const d = document.querySelector('.ladc'); return d && getComputedStyle(d).borderLeftColor })(),
      titles: [...document.querySelectorAll('.chh>b')].map(b => parseFloat(getComputedStyle(b).fontSize)) }));
    assert.strictEqual(r.anim, 0, 'no grow-in'); assert.ok(!r.fresh);
    assert.ok(r.meter.length && r.meter.every(x => x === 'none'), 'the meter has no glow: ' + r.meter);
    assert.ok(r.form.length && r.form.every(([bg, rad]) => bg === 'rgba(0, 0, 0, 0)' && rad === '0px'), 'W and L as letters, not badges: ' + JSON.stringify(r.form[0]));
    assert.strictEqual(r.glow, 0, 'no blurred photo behind the hero');
    assert.deepStrictEqual(r.dist, [GOLD, 'Line 24.5']); assert.strictEqual(r.lad, GOLD);
    assert.ok(r.titles.length >= 3 && r.titles.every(s => s >= 18 && s <= 22), 'card titles 18 to 22 px: ' + r.titles);
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  await done(B);
})();
