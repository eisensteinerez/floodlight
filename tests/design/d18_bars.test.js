// Erez's top priority (A): one shared bar chart, flKit.bars, modelled on a game-log chart. Chunky rounded bars coloured
// by the result (hit green, miss muted red, push grey, no purple), a dashed gold line with a value pill, values on top,
// opponent and date under full-size bars, a tooltip with date, opponent, value, minutes and result, no grow-in
// (Dec 11), a stub for 0, and no chart under 5 games. Checked at 1440 and 390.
// Run: node tests/design/d18_bars.test.js
const assert = require('assert');
const { boot, t, done } = require('../ui_dec8/harness');

const D = 864e5, T0 = Date.UTC(2026, 11, 6);
const G = (vals, o = {}) => vals.map((v, i) => ({ v, date: new Date(T0 - i * 2 * D).toISOString().slice(0, 10), oppAbbr: ['DAL', 'BOS', 'NYK', 'MIA'][i % 4], home: i % 2 === 1, min: 34 - (i % 3), ...o }));
const open = (B, w, o = {}) => B.page(w, '#/styleguide', { role: 'owner', ...o, before: async ctx => ctx.addInitScript(() => localStorage.setItem('floodlight-theme', 'stadium-gold')) });
const mount = (p, opts) => p.evaluate(o => { const el = document.createElement('div'); el.id = 'kbT'; el.style.cssText = 'position:fixed;inset:80px auto auto 10px;width:' + Math.min(640, innerWidth - 20) + 'px;z-index:9999;background:#111;padding:8px';
  document.getElementById('kbT')?.remove(); document.body.appendChild(el); el.innerHTML = flKit.bars(o); return el.innerHTML.length }, opts);
const hue = c => { const m = c.match(/[\d.]+/g).map(Number); const [r, g, b] = m.map(x => x / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; if (!d) return -1;
  const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return (h * 60 + 360) % 360 };

(async () => {
  const B = await boot();
  const VALS = [31, 24, 0, 33, 22, 26.5, 35, 27, 30, 25, 26, 29, 21, 28];
  for (const w of [1440, 390]) {
    await t(`${w}: bars coloured by result, rounded, a 0 stub, the dashed gold line with its pill`, async () => {
      const p = await open(B, w); await p.waitForTimeout(1500);
      await mount(p, { games: G(VALS), line: 26.5, side: 'over', stat: 'Points', size: 'full', w: Math.min(640, w - 40) });
      const r = await p.evaluate(() => {
        const s = document.querySelector('#kbT .kit-bars-svg'), bars = [...s.querySelectorAll('.bar')], ln = s.querySelector('.ln'), cs = getComputedStyle(ln);
        const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true });   // any CSS colour (oklab too) to rgb
        const stop = k => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = getComputedStyle(s.querySelector(`.g-${k}.b`)).stopColor; cv.fillRect(0, 0, 1, 1); return `rgb(${[...cv.getImageData(0, 0, 1, 1).data].slice(0, 3)})` };
        return { n: bars.length, kinds: bars.map(b => b.classList[1]), round: bars.filter(b => !b.classList.contains('z')).every(b => /Q/.test(b.getAttribute('d'))),
          dash: cs.strokeDasharray, sw: parseFloat(cs.strokeWidth), line: (() => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = cs.stroke; cv.fillRect(0, 0, 1, 1); return `rgb(${[...cv.getImageData(0, 0, 1, 1).data].slice(0, 3)})` })(),
          gold: (() => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--fl-line').trim(); cv.fillRect(0, 0, 1, 1); return `rgb(${[...cv.getImageData(0, 0, 1, 1).data].slice(0, 3)})` })(),
          pill: s.querySelector('.lnl')?.textContent, o: stop('o'), u: stop('u'), p: stop('p'), vals: [...s.querySelectorAll('.vl')].map(v => parseFloat(getComputedStyle(v).fontSize)),
          ax: [...s.querySelectorAll('.ax:not(.d)')].map(a => a.textContent), dates: [...s.querySelectorAll('.ax.d')].map(a => a.textContent),
          border: getComputedStyle(s).borderStyle, sw2: s.getBoundingClientRect().width, box: document.getElementById('kbT').getBoundingClientRect().width };
      });
      await p.context().close();
      assert.strictEqual(r.n, 10, 'full charts open on L10');
      assert.deepStrictEqual(r.kinds, ['u', 'o', 'o', 'o', 'p', 'u', 'o', 'z', 'u', 'o'], 'oldest left; hit, miss, push and the 0 stub');
      assert.ok(r.round, 'rounded tops');
      // v3 (Dec 13): the threshold is the dashed gold line every chart draws (rd-base.css dashes the older kit chart on
      // purpose so it matches flChart; batch 1 made the threshold gold, --fl-line). Was: a solid 2 px line.
      assert.ok(r.dash && r.dash !== 'none', 'the line is dashed, like flChart: ' + r.dash);
      assert.strictEqual(r.line, r.gold, 'the line is the gold threshold colour (--fl-line)');
      assert.ok(r.sw >= 1.5 && r.sw <= 2, 'a 1.5 to 2 px line: ' + r.sw);
      assert.strictEqual(r.pill, '26.5', 'the value pill at the end of the line');
      const ho = hue(r.o), hu = hue(r.u);
      assert.ok(ho > 90 && ho < 190, 'hits are green: ' + r.o);
      assert.ok(hu < 30 || hu > 340, 'misses are red: ' + r.u);
      for (const c of [r.o, r.u, r.p]) { const h = hue(c); assert.ok(h < 0 || h < 250 || h > 330, 'no purple or pink: ' + c) }
      assert.ok(r.vals.length >= 9 && r.vals.every(f => f >= 12), 'a readable value on the bars: ' + r.vals);
      assert.ok(r.ax.every(a => /^(@|vs )[A-Z]{3}$/.test(a)) && r.ax.length >= 4, 'opponent under the bars: ' + r.ax);
      assert.ok(r.dates.every(d => /^\d{1,2}\/\d{1,2}$/.test(d)), 'and the date');
      assert.ok(r.border === 'none', 'no chart border');
      assert.ok(r.sw2 <= r.box + 1, 'fits its box');
    });
  }
  await t('L5 / L10 / L20 / Season switch, only windows that add games', async () => {
    const p = await open(B, 1440); await p.waitForTimeout(1500);
    await mount(p, { games: G(VALS), line: 26.5, size: 'full', w: 600 });
    const opts = await p.$$eval('#kbT .kit-bars-w', b => b.map(x => x.textContent));
    assert.deepStrictEqual(opts, ['L5', 'L10', 'L20'], '14 games: no Season button that repeats L20');
    await p.click('#kbT [data-kb-n="5"]'); await p.waitForTimeout(200);
    assert.strictEqual(await p.$$eval('#kbT .bar', b => b.length), 5);
    assert.strictEqual(await p.$eval('#kbT .kit-bars-w.on', b => b.getAttribute('aria-pressed')), 'true');
    await p.click('#kbT [data-kb-n="20"]'); await p.waitForTimeout(200);
    assert.strictEqual(await p.$$eval('#kbT .bar', b => b.length), 14);
    await mount(p, { games: G(VALS.slice(0, 8)), line: 26.5, size: 'full', w: 600 });
    assert.deepStrictEqual(await p.$$eval('#kbT .kit-bars-w', b => b.map(x => x.textContent)), ['L5', 'L10']);
    await p.context().close();
  });
  await t('the tooltip gives date, opponent, value, minutes and the result against the line', async () => {
    const p = await open(B, 1440); await p.waitForTimeout(1500);
    await mount(p, { games: G(VALS), line: 26.5, stat: 'Points', size: 'full', w: 600 });
    await p.hover('#kbT .hit[data-i="9"] .hb'); await p.waitForTimeout(250);
    const tip = await p.$eval('#kbT .kit-gl-tip', e => ({ hidden: e.hidden, text: e.textContent.replace(/\s+/g, ' ').trim() }));
    assert.ok(!tip.hidden, 'shows on hover');
    assert.match(tip.text, /12\/6/); assert.match(tip.text, /DAL/); assert.match(tip.text, /31/); assert.match(tip.text, /points/i); assert.match(tip.text, /34 min/); assert.match(tip.text, /Over/i);
    await p.focus('#kbT .kit-bars-svg'); await p.keyboard.press('ArrowLeft'); await p.waitForTimeout(150);
    assert.match(await p.$eval('#kbT .kit-gl-tip', e => e.textContent), /12\/4/, 'arrow keys read the games');
    await p.context().close();
  });
  await t('no grow-in (Erez, Dec 11: no chart entrance theatrics): bars are drawn in place, first draw or redraw', async () => {
    const p = await open(B, 1440); await p.waitForTimeout(1500);
    await mount(p, { games: G(VALS), line: 26.5, size: 'full', w: 600 });
    assert.strictEqual(await p.$eval('#kbT .bar', b => getComputedStyle(b).animationName), 'none');
    assert.strictEqual(await p.$$eval('#kbT .vl', v => v.filter(x => getComputedStyle(x).animationName !== 'none').length), 0);
    await mount(p, { games: G(VALS), line: 26.5, size: 'full', w: 600, still: true });
    assert.strictEqual(await p.$eval('#kbT .bar', b => getComputedStyle(b).animationName), 'none');
    await p.context().close();
  });
  await t('under 5 games there is no chart, and it says so', async () => {
    const p = await open(B, 1440); await p.waitForTimeout(1500);
    await mount(p, { games: G([20, 22, 25]), line: 21.5, size: 'full' });
    assert.strictEqual(await p.$('#kbT svg'), null);
    assert.match(await p.$eval('#kbT', e => e.textContent), /Only 3 games on record so far\. The chart shows from 5 games\./);
    await mount(p, { games: G([20, 22]), line: 21.5 });
    assert.match(await p.$eval('#kbT', e => e.textContent), /^2 games so far$/);
    await p.context().close();
  });
  await t('spark and chart draw with the same component', async () => {
    const p = await open(B, 1440); await p.waitForTimeout(1500);
    const r = await p.evaluate(g => ({ s: flKit.spark({ games: g, line: 26.5 }), c: flKit.chart({ games: g, line: 26.5 }) }), G(VALS));
    assert.match(r.s, /kit-bars-svg is-card/); assert.match(r.c, /kit-bars-svg is-full/); assert.match(r.c, /kit-bars-win/);
    await p.context().close();
  });
  // the 6:55 AM queue (Dec 9): zero games are a grey stub with a "0" by default, one compact size, tooltips never stay
  // behind, and the cached-first loader draws the kept copy at once
  await t('zeros: every 0 is a 4 px stub in the pick\'s colour at every size (msg-20; zeros: grey keeps grey), with a "0" over it on full and card charts (not on row-size ones); the compact chart is 140 x 40 with no pill or labels', async () => {
    const p = await open(B, 1440); await p.waitForTimeout(1200);
    const r = await p.evaluate(G0 => { const out = {}; for (const [k, html] of Object.entries({
      full: flKit.bars({ games: G0, line: .5, side: 'under', stat: 'Goals', size: 'full', switch: false, w: 600 }),
      card: flKit.spark({ games: G0, line: .5, side: 'under' }), compact: flKit.compact({ games: G0, line: .5, side: 'over' }),
      grey: flKit.bars({ games: G0, line: .5, side: 'under', size: 'card', zeros: 'grey' }) })) {
      const el = document.createElement('div'); el.innerHTML = html; document.body.appendChild(el); const s = el.querySelector('svg');
      const z = [...s.querySelectorAll('.bar.z')]; out[k] = { z: z.length, grey: z.filter(b => !b.getAttribute('fill')).length, h: z.map(b => Math.round(b.getBBox().height)), labels: [...s.querySelectorAll('text.z0, text.vl')].filter(x => x.textContent === '0').length,
        w: s.getAttribute('width'), hgt: s.getAttribute('height'), pill: !!s.querySelector('.lnbg'), vals: s.querySelectorAll('text.vl:not(.z0)').length, ln: !!s.querySelector('.ln') }; el.remove() } return out }, G([0, 1, 0, 0, 2, 0, 0, 1, 0, 0]));
    for (const k of ['full', 'card', 'compact']) { assert.strictEqual(r[k].z, 7, k); assert.strictEqual(r[k].grey, 0, k + ' stubs wear the result colour'); assert.ok(r[k].h.every(h => h === (k === 'full' ? 8 : 4)), k + (k === 'full' ? ' 8 px (v1.140 review)' : ' 4 px') + ': ' + r[k].h) }
    assert.strictEqual(r.full.labels, 7, 'a "0" over each at full size'); assert.strictEqual(r.card.labels, 0, 'row size: no labels'); assert.strictEqual(r.compact.labels, 0, 'compact: no labels')
    assert.strictEqual(r.grey.grey, 7, "zeros: 'grey' keeps grey stubs");
    assert.deepStrictEqual([r.compact.w, r.compact.hgt, r.compact.pill, r.compact.vals, r.compact.ln], ['140', '40', false, 0, true]);
    await p.context().close();
  });
  await t('tooltips close when the pointer leaves, on scroll and on a tap outside; a tap keeps one open', async () => {
    const p = await open(B, 1440, { touch: true }); await p.waitForTimeout(1200);
    await mount(p, { games: G(VALS), line: 26.5, side: 'over', stat: 'Points', size: 'full', w: 600 });
    const shown = () => p.evaluate(() => !document.querySelector('#kbT .kit-gl-tip').hidden);
    const b = await (await p.$('#kbT .hit:nth-of-type(4) .bar')).boundingBox(), at = [b.x + b.width / 2, b.y + b.height - 4];
    await p.mouse.move(...at); assert.ok(await shown(), 'hover shows it');
    await p.evaluate(() => document.dispatchEvent(new Event('scroll'))); assert.ok(!(await shown()), 'scroll closes it');
    const b2 = await (await p.$('#kbT .hit:nth-of-type(6) .bar')).boundingBox(); await p.mouse.move(b2.x + b2.width / 2, b2.y + b2.height - 4); assert.ok(await shown(), 'the next bar shows it again');
    await p.evaluate(() => document.documentElement.dispatchEvent(new MouseEvent('mouseleave'))); assert.ok(!(await shown()), 'leaving the window closes it');
    await p.touchscreen.tap(...at); await p.waitForTimeout(100); assert.ok(await shown(), 'a tap shows it and keeps it');
    await p.touchscreen.tap(1300, 700); await p.waitForTimeout(100); assert.ok(!(await shown()), 'a tap outside closes it');
    await p.context().close();
  });
  await t('cached first: the kept copy draws at once with "Updated x min ago", then the fresh answer replaces it; a failed refresh keeps the copy', async () => {
    const p = await open(B, 1440); await p.waitForTimeout(800);
    const r = await p.evaluate(async () => {
      localStorage.setItem('fl.cf.t1', JSON.stringify({ at: Date.now() - 5 * 6e4, data: { n: 1 } }));
      const seen = []; let skel = 0;
      const d = await flKit.cacheFirst({ key: 't1', load: () => new Promise(res => setTimeout(() => res({ n: 2 }), 50)), skeleton: () => skel++, render: (x, m) => seen.push([x.n, m.cached, m.tag.replace(/<[^>]+>/g, '')]) });
      const kept = JSON.parse(localStorage.getItem('fl.cf.t1'));
      const seen2 = []; const d2 = await flKit.cacheFirst({ key: 't2', load: () => Promise.resolve({ n: 3 }), skeleton: () => skel++, render: x => seen2.push(x.n) });
      localStorage.setItem('fl.cf.t3', JSON.stringify({ at: Date.now() - 9 * 6e4, data: { n: 4 } }));
      const d3 = await flKit.cacheFirst({ key: 't3', load: () => Promise.reject(new Error('down')), render: () => {} });
      const none = await flKit.cacheFirst({ key: 't4', load: () => Promise.reject(new Error('down')), render: () => {} }).then(() => 'resolved', () => 'rejected');
      flKit.cacheFirst.clear('t'); return { seen, d, kept: kept.data.n, seen2, d2, d3, skel, none, left: Object.keys(localStorage).filter(k => k.startsWith('fl.cf.t')).length };
    });
    assert.deepStrictEqual(r.seen, [[1, true, 'Updated 5 minutes ago · refreshing'], [2, false, 'Updated just now']]);
    assert.strictEqual(r.d.n, 2); assert.strictEqual(r.kept, 2); assert.deepStrictEqual(r.seen2, [3]); assert.strictEqual(r.skel, 1, 'a skeleton only when nothing is kept');
    assert.strictEqual(r.d3.n, 4, 'a failed refresh keeps the copy'); assert.strictEqual(r.none, 'rejected'); assert.strictEqual(r.left, 0);
    await p.context().close();
  });
  done(B);
})();
